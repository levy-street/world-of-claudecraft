import { beforeEach, describe, expect, it } from 'vitest';
import { setLanguage } from '../src/ui/i18n';
import { PartyConnectionNotices } from '../src/ui/party_connection_notices';
import type { PartyInfo } from '../src/world_api';

const SELF = 1;

function info(...members: Array<[pid: number, name: string, connected?: number]>): PartyInfo {
  return {
    leader: SELF,
    raid: false,
    members: members.map(([pid, name, connected]) => ({ pid, name, connected })),
  } as unknown as PartyInfo;
}

describe('PartyConnectionNotices', () => {
  const said: string[] = [];
  let notices: PartyConnectionNotices;
  const update = (next: PartyInfo | null) => {
    said.length = 0;
    notices.update(next, SELF, (text) => said.push(text));
    return [...said];
  };

  beforeEach(() => {
    setLanguage('en');
    notices = new PartyConnectionNotices();
  });

  it('says once that a member dropped and once that they returned', () => {
    expect(update(info([SELF, 'Me', 1], [2, 'Tank', 1]))).toEqual([]);
    expect(update(info([SELF, 'Me', 1], [2, 'Tank', 0]))).toEqual(['Tank lost connection.']);
    expect(update(info([SELF, 'Me', 1], [2, 'Tank', 0]))).toEqual([]);
    expect(update(info([SELF, 'Me', 1], [2, 'Tank', 1]))).toEqual(['Tank has reconnected.']);
  });

  it('stays quiet for the viewer, for a first sighting and for an older server', () => {
    expect(update(info([SELF, 'Me', 0], [2, 'Tank', 0]))).toEqual([]);
    expect(update(info([SELF, 'Me', 1], [2, 'Tank', 0], [3, 'Healer']))).toEqual([]);
    expect(update(info([SELF, 'Me', 1], [2, 'Tank', 0], [3, 'Healer', 1]))).toEqual([]);
  });

  it('forgets a member who left and the whole group once it ends', () => {
    update(info([SELF, 'Me', 1], [2, 'Tank', 0], [3, 'Healer', 1]));
    update(info([SELF, 'Me', 1], [3, 'Healer', 1]));
    expect(update(info([SELF, 'Me', 1], [2, 'Tank', 1], [3, 'Healer', 1]))).toEqual([]);
    update(null);
    expect(update(info([SELF, 'Me', 1], [3, 'Healer', 0]))).toEqual([]);
  });
});
