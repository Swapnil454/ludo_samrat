import {
  buildUnityCommand,
  parseUnityEvent,
  UnityCommandQueue,
} from '../src/unity/bridgeProtocol';

describe('RN <-> Unity bridge protocol', () => {
  test('queues commands until UNITY_READY and flushes in exact FIFO order', () => {
    const sent: string[] = [];
    const queue = new UnityCommandQueue(msg => sent.push(msg));

    queue.send('INIT_MATCH', { my_seat: 0 });
    queue.send('SET_TURN', { seat: 0, phase: 'awaiting_roll' });
    expect(sent).toHaveLength(0);
    expect(queue.pendingCount()).toBe(2);

    queue.markReady();
    expect(sent).toHaveLength(2);
    expect(queue.pendingCount()).toBe(0);
    expect(JSON.parse(sent[0]).type).toBe('INIT_MATCH');
    expect(JSON.parse(sent[1]).type).toBe('SET_TURN');

    // Subsequent commands dispatch immediately
    queue.send('PLAY_DICE_ROLL', { seat: 0, value: 6 });
    expect(sent).toHaveLength(3);
  });

  test('parses valid Unity events and rejects invalid envelopes', () => {
    const ok = parseUnityEvent('{"v":1,"type":"TAP_TOKEN","payload":{"token_id":2}}');
    expect(ok).toEqual({ v: 1, type: 'TAP_TOKEN', payload: { token_id: 2 } });
    expect(parseUnityEvent('{"v":2,"type":"TAP_TOKEN"}')).toBeNull();
    expect(parseUnityEvent('not-json')).toBeNull();
    expect(buildUnityCommand('TEARDOWN_MATCH', {})).toBe('{"v":1,"type":"TEARDOWN_MATCH","payload":{}}');
  });
});
