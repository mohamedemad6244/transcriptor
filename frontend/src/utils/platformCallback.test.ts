import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { expect, it, vi } from 'vitest';

const script = readFileSync('public/platform-callback.html', 'utf8').split('<script>')[1].split('</script>')[0];
function relay(search: string) {
  const message = { textContent: '' };
  const close = vi.fn();
  const replaceState = vi.fn();
  const postMessage = vi.fn();
  let expire = () => {};
  let channel!: BroadcastChannel;
  runInNewContext(script, {
    location: {search, pathname: '/platform-callback.html'}, URLSearchParams,
    history: {replaceState}, document: {querySelector: () => message}, window: {close},
    BroadcastChannel: class {
      constructor() { channel = this as unknown as BroadcastChannel; }
      postMessage = postMessage;
      close = vi.fn();
    },
    setTimeout: (fn: () => void) => { expire = fn; }, clearTimeout: vi.fn(),
  });
  expect(replaceState).toHaveBeenCalledWith(null, '', '/platform-callback.html');
  return {message, close, postMessage, expire, reply: (data: unknown) =>
    channel.onmessage!({data} as MessageEvent)};
}

it('closes only after the matching server confirmation', () => {
  const popup = relay('?state=abc&code=test');
  expect(popup.postMessage).toHaveBeenCalledWith({state:'abc',code:'test'});
  popup.reply({state:'other',connected:true});
  expect(popup.close).not.toHaveBeenCalled();
  popup.reply({state:'abc',connected:true});
  expect(popup.close).toHaveBeenCalledOnce();
});

it('keeps a denied connection visible', () => {
  const popup = relay('?state=abc&error=access_denied');
  popup.reply({state:'abc',connected:false});
  expect(popup.message.textContent).toContain('failed');
  expect(popup.close).not.toHaveBeenCalled();
});

it('handles a missing opener or missing state', () => {
  expect(relay('?code=test').postMessage).not.toHaveBeenCalled();
  const popup = relay('?state=abc&code=test');
  popup.expire();
  expect(popup.message.textContent).toContain('No confirmation');
});
