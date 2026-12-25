// Chat lines for a group member who loses connection and comes back. The server
// reports it on the party payload (PartyMemberInfo.connected, 0 when lost); this
// watches that bit for each member and says so once per change. A member first
// seen (joining, or the first payload after a login) only seeds the state, and
// the viewer's own row is ignored.
import type { PartyInfo } from '../world_api';
import { t } from './i18n';

export class PartyConnectionNotices {
  private known = new Map<number, boolean>();

  update(info: PartyInfo | null, selfId: number, say: (text: string) => void): void {
    if (!info) {
      if (this.known.size > 0) this.known.clear();
      return;
    }
    for (const { pid, name, connected } of info.members) {
      if (pid === selfId) continue;
      const online = connected !== 0;
      const before = this.known.get(pid);
      if (before === online) continue;
      this.known.set(pid, online);
      if (before === undefined) continue;
      say(
        online
          ? t('hudChrome.partyFrames.connectionBack', { name })
          : t('hudChrome.partyFrames.connectionLost', { name }),
      );
    }
    if (this.known.size < info.members.length) return;
    const present = new Set(info.members.map((member) => member.pid));
    for (const pid of this.known.keys()) if (!present.has(pid)) this.known.delete(pid);
  }
}
