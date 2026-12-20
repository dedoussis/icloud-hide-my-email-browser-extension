import { randomUUID } from 'node:crypto';
import {
  expect,
  type Page,
  type Request,
  type Response,
} from '@playwright/test';
import type { HmeEmail } from '../src/iCloudClient';

type Write = 'reserve' | 'deactivate' | 'delete';

async function result(response: Response) {
  const data = await response.json().catch(() => null);
  if (!response.ok() || data?.success !== true)
    throw new Error(
      'iCloud did not confirm the operation (HTTP ' + response.status() + ')'
    );
  return data.result;
}

// Only one exact request is authorized at a time. Never derive the deletion
// target from a search result, row position or a label alone.
export class AliasLifecycle {
  private pending?: { url: string; body: string };
  private readonly sent = new Set<string>();
  private readonly label = 'HME test ' + randomUUID().slice(0, 12);

  consume(request: Request) {
    if (
      !this.pending ||
      request.method() !== 'POST' ||
      request.url() !== this.pending.url ||
      request.postData() !== this.pending.body
    )
      return false;
    this.sent.add(request.url());
    this.pending = undefined;
    return true;
  }

  private async write(
    page: Page,
    url: string,
    body: Record<string, string>,
    click?: () => Promise<void>
  ) {
    // A lost response does not mean the write failed. Never send it twice.
    if (this.sent.has(url))
      throw new Error(
        'Unconfirmed iCloud write. Check the temporary label manually.'
      );
    const request = { url, body: JSON.stringify(body) };
    this.pending = request;
    try {
      const [response] = await Promise.all([
        page.waitForResponse(
          (r) => r.url() === url && r.request().method() === 'POST',
          { timeout: 15000 }
        ),
        click
          ? click()
          : page.evaluate(async ({ url, body }) => {
              await fetch(url, { method: 'POST', body });
            }, request),
      ]);
      return await result(response);
    } finally {
      this.pending = undefined;
    }
  }

  async run(
    page: Page,
    list: Response,
    generated: Response,
    before: HmeEmail[]
  ) {
    const base = list.url().slice(0, -'/v2/hme/list'.length);
    const endpoint = (name: Write) => base + '/v1/hme/' + name;
    const address = (await result(generated))?.hme;
    if (
      generated.url() !== base + '/v1/hme/generate' ||
      typeof address !== 'string' ||
      !address.includes('@') ||
      before.some((a) => a.hme === address || a.label === this.label)
    )
      throw new Error('Expected a new suggestion from the same iCloud service');

    page.setDefaultTimeout(8000);
    await page.getByLabel('Label').fill(this.label);
    await page.getByLabel('Note').fill(this.label);
    console.log(
      'Temporary alias label for manual cleanup if interrupted: ' + this.label
    );
    const reservation = await this.write(
      page,
      endpoint('reserve'),
      { hme: address, label: this.label, note: this.label },
      () => page.getByRole('button', { name: 'Use', exact: true }).click()
    );
    const saved = reservation?.hme;
    const id = saved?.anonymousId;
    if (
      typeof id !== 'string' ||
      !id.trim() ||
      saved.hme !== address ||
      saved.label !== this.label ||
      before.some((a) => a.anonymousId === id)
    )
      throw new Error(
        'Cannot verify ownership of the reservation. Check the temporary label manually.'
      );

    const body = { anonymousId: id };
    let deactivated = false;
    let deleted = false;
    try {
      await page.getByRole('alert').waitFor();
      await page.getByText('Manage emails').click();
      await page.getByRole('button', { name: this.label, exact: true }).click();
      await this.write(page, endpoint('deactivate'), body, () =>
        page.getByTitle('Deactivate', { exact: true }).click()
      );
      deactivated = true;
      await this.write(page, endpoint('delete'), body, () =>
        page.getByTitle('Delete', { exact: true }).click()
      );
      deleted = true;
    } finally {
      // Finish missed UI actions in order. A failed deactivation stops deletion.
      if (!deactivated) await this.write(page, endpoint('deactivate'), body);
      if (!deleted) await this.write(page, endpoint('delete'), body);
      await verifyRemoval(page, list.url(), id, address);
    }
  }
}

async function verifyRemoval(
  page: Page,
  listUrl: string,
  id: string,
  address: string
) {
  const removed = await page.evaluate(
    async ({ url, id, address }) => {
      const response = await fetch(url);
      const data = await response.json();
      const aliases = data?.result?.hmeEmails;
      return (
        response.ok &&
        data?.success === true &&
        Array.isArray(aliases) &&
        !aliases.some(
          (a: HmeEmail) => a.anonymousId === id || a.hme === address
        )
      );
    },
    { url: listUrl, id, address }
  );
  expect(
    removed,
    'Expected the temporary alias to be absent from a fresh list'
  ).toBe(true);
}
