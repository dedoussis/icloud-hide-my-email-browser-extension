import {
  ActiveInputElementWriteData,
  GenerationResponseData,
  Message,
  MessageType,
  ReservationRequestData,
} from '../../messages';
import './index.css';
import browser from 'webextension-polyfill';
import { getBrowserStorageValue } from '../../storage';

const EMAIL_INPUT_QUERY_STRING =
  'input[type="email"], input[name="email"], input[id="email"]';

const LOADING_COPY = 'Hide My Email — Loading...';

// A unique CSS class prefix is used to guarantee that the style injected
// by the extension does not interfere with the existing style of
// a web page.
const STYLE_CLASS_PREFIX = 'd1691f0f-b8f0-495e-9ffb-fe4e6f84b518';

const className = (shortName: string): string =>
  `${STYLE_CLASS_PREFIX}-${shortName}`;

type InlineSuggestion = {
  input: HTMLInputElement;
  button: HTMLButtonElement;
  elementId: string;
  listeners: AbortController;
  hme?: string;
  pending?: { hme: string; value: string };
};

const setButton = (
  button: HTMLButtonElement,
  text: string,
  state: 'loading' | 'ready' | 'error'
) => {
  button.textContent = text;
  button.disabled = state !== 'ready';
  button.classList.toggle(className('hover-button'), state === 'ready');
  button.classList.toggle(className('cursor-pointer'), state === 'ready');
  button.classList.toggle(className('cursor-progress'), state === 'loading');
  button.classList.toggle(className('cursor-not-allowed'), state === 'error');
};

export default async function main(): Promise<void> {
  const options = await getBrowserStorageValue('iCloudHmeOptions');
  let active: InlineSuggestion | undefined;

  const dismiss = () => {
    active?.listeners.abort();
    active?.button.remove();
    active = undefined;
  };

  const reserve = async (event: MouseEvent) => {
    if (!event.isTrusted || event.button !== 0 || !active?.hme) return;
    const { button, input, elementId, hme } = active;
    if (button.disabled) return;
    event.preventDefault();

    // Cancel if the page changed the suggestion or moved it away from its field.
    if (
      !input.isConnected ||
      input.nextSibling !== button ||
      button.textContent !== hme ||
      (document.activeElement !== input && document.activeElement !== button)
    ) {
      dismiss();
      return;
    }

    active.hme = undefined;
    active.pending = { hme, value: input.value };
    input.addEventListener('input', dismiss, {
      signal: active.listeners.signal,
    });
    if (document.activeElement === button) input.focus({ preventScroll: true });
    setButton(button, LOADING_COPY, 'loading');
    await browser.runtime.sendMessage({
      type: MessageType.ReservationRequest,
      data: { hme, label: window.location.host, elementId },
    } as Message<ReservationRequestData>);
  };

  const onFocus = async (event: FocusEvent) => {
    const input = event.currentTarget;
    if (!(input instanceof HTMLInputElement)) return;
    if (document.activeElement !== input || active?.input === input) return;
    dismiss();
    const button = document.createElement('button');
    const elementId = crypto.getRandomValues(new Uint32Array(4)).join('-');
    const listeners = new AbortController();
    const { signal } = listeners;
    active = { input, button, elementId, listeners };
    button.type = 'button';
    button.classList.add(className('button'));
    setButton(button, LOADING_COPY, 'loading');
    const onBlur = (e: FocusEvent) => {
      if (e.relatedTarget !== input && e.relatedTarget !== button) dismiss();
    };
    input.addEventListener('blur', onBlur, { signal });
    button.addEventListener('blur', onBlur, { signal });
    button.addEventListener('mousedown', (e) => e.preventDefault(), { signal });
    button.addEventListener('click', reserve, { signal });
    input.after(button);
    await browser.runtime.sendMessage({
      type: MessageType.GenerateRequest,
      data: elementId,
    });
  };

  const addButtonSupport = (input: HTMLInputElement) => {
    if (options?.autofill.button !== false) {
      input.addEventListener('focus', onFocus);
    }
    return input;
  };

  const removeButtonSupport = (input: HTMLInputElement) => {
    if (active?.input === input) dismiss();
    input.removeEventListener('focus', onFocus);
  };

  const emailInputElements = document.querySelectorAll<HTMLInputElement>(
    EMAIL_INPUT_QUERY_STRING
  );
  const autofillableInputElements = Array.from(
    emailInputElements,
    addButtonSupport
  );

  const mutationCallback: MutationCallback = (mutations) => {
    mutations.forEach((mutation) => {
      mutation.addedNodes.forEach((node) => {
        if (!(node instanceof Element)) {
          return;
        }

        const addedElements = node.querySelectorAll<HTMLInputElement>(
          EMAIL_INPUT_QUERY_STRING
        );
        addedElements.forEach((el) => {
          const elementExists = autofillableInputElements.some((item) =>
            el.isEqualNode(item)
          );
          if (!elementExists) {
            autofillableInputElements.push(addButtonSupport(el));
          }
        });
      });

      mutation.removedNodes.forEach((node) => {
        if (!(node instanceof Element)) {
          return;
        }

        if (
          active &&
          (node.contains(active.button) || node.contains(active.input))
        ) {
          dismiss();
        }
        const removedElements = node.querySelectorAll<HTMLInputElement>(
          EMAIL_INPUT_QUERY_STRING
        );
        removedElements.forEach((el) => {
          const foundIndex = autofillableInputElements.findIndex((item) =>
            el.isEqualNode(item)
          );
          if (foundIndex !== -1) {
            const [input] = autofillableInputElements.splice(foundIndex, 1);
            removeButtonSupport(input);
          }
        });
      });
    });
  };

  const observer = new MutationObserver(mutationCallback);
  observer.observe(document.body, {
    childList: true,
    attributes: false,
    subtree: true,
  });

  browser.runtime.onMessage.addListener((uncastedMessage: unknown) => {
    const message = uncastedMessage as Message<unknown>;

    switch (message.type) {
      case MessageType.Autofill:
        autofillableInputElements.forEach((inputElement) => {
          inputElement.value = message.data as string;
          inputElement.dispatchEvent(new Event('input', { bubbles: true }));
          removeButtonSupport(inputElement);
        });
        break;
      case MessageType.GenerateResponse:
      case MessageType.ReservationResponse:
        {
          const { hme, elementId, error } =
            message.data as GenerationResponseData;
          if (!active || active.elementId !== elementId) break;
          const { input, button, pending } = active;
          if (message.type === MessageType.GenerateResponse && pending) break;
          if (!input.isConnected || input.nextSibling !== button) {
            dismiss();
            break;
          }
          if (error) {
            setButton(button, error, 'error');
            break;
          }
          if (!hme) break;

          if (message.type === MessageType.GenerateResponse) {
            active.hme = hme;
            setButton(button, hme, 'ready');
            break;
          }

          if (pending?.hme !== hme || input.value !== pending.value) {
            dismiss();
            break;
          }
          removeButtonSupport(input);
          input.value = hme;
          input.dispatchEvent(new Event('input', { bubbles: true }));
          input.dispatchEvent(new Event('change', { bubbles: true }));
        }
        break;
      case MessageType.ActiveInputElementWrite:
        {
          const { activeElement } = document;
          if (!activeElement || !(activeElement instanceof HTMLInputElement)) {
            break;
          }

          const {
            data: { text, copyToClipboard },
          } = message as Message<ActiveInputElementWriteData>;
          activeElement.value = text;
          activeElement.dispatchEvent(new Event('input', { bubbles: true }));
          activeElement.dispatchEvent(new Event('change', { bubbles: true }));
          if (copyToClipboard) {
            navigator.clipboard.writeText(text);
          }

          removeButtonSupport(activeElement);
        }
        break;
      default:
        break;
    }

    return undefined;
  });
}
