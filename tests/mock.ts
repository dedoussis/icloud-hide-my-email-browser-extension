import type { Route } from '@playwright/test';

export const suggestion = 'orchid.42@example.test';
export const alternate = 'second@example.test';
const forwardTo = 'owner@example.test';
export const setupUrl = 'https://setup.icloud.com/setup/ws/1';
const webservices = {
  premiummailsettings: { url: 'https://mock.icloud.com', status: 'active' },
};

function alias(hme: string, label: string, note: string, id: number) {
  return {
    hme,
    label,
    note,
    anonymousId: String(id),
    isActive: true,
    forwardToEmail: forwardTo,
    createTimestamp: Date.UTC(2024, 0, id),
    origin: 'ON_DEMAND',
    domain: '',
    recipientMailId: '1',
  };
}

type Operation = 'generation' | 'reservation' | 'alias change';

export class MockAccount {
  emails = [
    alias('books@example.test', 'Bookshop', 'Reading', 1),
    alias('train@example.test', 'Travel', 'Tickets', 2),
  ];
  private nextId = this.emails.length + 1;
  selected = forwardTo;
  expired = false;
  rejectLogin = false;
  rejectLogout = false;
  suggestions: string[] = [];
  generated = 0;
  reservations = 0;
  rejectGeneration = false;
  rejectList = false;
  rejectChange = false;
  rejectReservation = false;
  unexpected: string[] = [];

  // Pause only the first matching request. Later requests can finish first.
  private paused?: Operation;
  private release?: () => void;

  pauseNext(operation: Operation) {
    if (this.paused || this.release)
      throw new Error('A request is already paused');
    this.paused = operation;
  }

  private waitIfPaused(operation: Operation) {
    if (this.paused !== operation) return;
    this.paused = undefined;
    return new Promise<void>((resolve) => {
      this.release = resolve;
    });
  }

  resume() {
    this.paused = undefined;
    this.release?.();
    this.release = undefined;
  }

  async handle(route: Route) {
    const request = route.request();
    const key = request.method() + ' ' + request.url();
    const headers = { 'Access-Control-Allow-Origin': '*' };
    const httpError = (status: number) =>
      route.fulfill({ headers, status, json: {} });
    const success = (result: unknown) =>
      route.fulfill({ headers, json: { success: true, result } });
    const reject = (errorMessage: string) =>
      route.fulfill({
        headers,
        json: { success: false, error: { errorMessage } },
      });
    switch (key) {
      case 'POST ' + setupUrl + '/validate':
        return route.fulfill({
          headers,
          status: this.expired ? 401 : 200,
          json: { webservices },
        });
      case 'GET https://www.icloud.com/':
        return route.fulfill({
          contentType: 'text/html',
          body: '<!doctype html><title>Mock account</title>',
        });
      case 'POST ' + setupUrl + '/accountLogin':
        if (this.rejectLogin) return httpError(403);
        this.expired = false;
        return success({});
      case 'POST ' + setupUrl + '/logout':
        if (request.postDataJSON().allBrowsers !== false) break;
        if (this.rejectLogout) return httpError(503);
        this.expired = true;
        return success({});
      case 'GET https://mock.icloud.com/v2/hme/list':
        if (this.rejectList) return httpError(503);

        return success({
          hmeEmails: this.emails,
          selectedForwardTo: this.selected,
          forwardToEmails: [forwardTo, alternate],
        });
      case 'POST https://mock.icloud.com/v1/hme/generate': {
        this.generated++;
        // Allocate in request order even when responses arrive out of order.
        const hme = this.suggestions.shift() ?? suggestion;
        await this.waitIfPaused('generation');
        if (this.rejectGeneration) return reject('Generation unavailable');
        return success({ hme });
      }
      case 'POST https://mock.icloud.com/v1/hme/reserve': {
        this.reservations++;
        await this.waitIfPaused('reservation');
        if (this.expired) return httpError(401);
        if (this.rejectReservation) return reject('Address unavailable');
        const { hme, label, note } = request.postDataJSON();
        if (!hme || !label || this.emails.some((email) => email.hme === hme))
          break;
        const saved = alias(hme, label, note, this.nextId++);
        saved.forwardToEmail = this.selected;
        this.emails.push(saved);
        return success({ hme: saved });
      }
      case 'POST https://mock.icloud.com/v1/hme/updateForwardTo': {
        const { forwardToEmail } = request.postDataJSON();
        if (![forwardTo, alternate].includes(forwardToEmail)) break;
        if (this.rejectChange) return reject('Update failed');
        this.selected = forwardToEmail;
        this.emails.forEach((email) => (email.forwardToEmail = forwardToEmail));
        return success({});
      }
      case 'POST https://mock.icloud.com/v1/hme/deactivate':
      case 'POST https://mock.icloud.com/v1/hme/reactivate':
      case 'POST https://mock.icloud.com/v1/hme/delete': {
        await this.waitIfPaused('alias change');
        const { anonymousId } = request.postDataJSON();
        const email = this.emails.find(
          (item) => item.anonymousId === anonymousId
        );
        if (!email) break;
        if (this.rejectChange) return reject('Update failed');
        if (key.endsWith('/delete')) {
          if (email.isActive) break;
          this.emails = this.emails.filter((item) => item !== email);
        } else {
          const activate = key.endsWith('/reactivate');
          if (activate === email.isActive) break;
          email.isActive = activate;
        }
        return success({});
      }
    }
    this.unexpected.push(key);
    return route.abort();
  }
}
