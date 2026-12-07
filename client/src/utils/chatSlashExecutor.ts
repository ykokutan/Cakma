import { resolvePublicServerOrigin } from './authFetch';
import { appToast } from './appDialogs';
import { executeDiceRollCommand, parseReminderDurationMs } from './builtInSlashCommands';
import { splitIntoBalancedTeams, formatTeamSplitMarkdown } from './teamSplitter';
import type { Channel, Server, User } from '../types';

export interface ExecuteChatSlashCommandParams {
  finalMessage: string;
  isDirectSpace: boolean;
  activeServer: Server | null;
  activeChannel: Channel | null;
  currentUser: User | null;
  currentServerHost: string;
  onlineUsers: User[];
  sendMessage: (content: string) => void;
  setInputText: (val: string) => void;
  setIsPollModalOpen: (v: boolean) => void;
  setIsLfgModalOpen: (v: boolean) => void;
  clearChannelMessages: (serverId: string, channelId: string, count: number) => void;
  createServerInvite: (serverId: string, maxUses?: number, maxAgeHours?: number) => Promise<{ code: string } | null>;
  addReminder: (text: string, delayMs: number) => void;
  createGiveaway: (prize: string, durationMs: number, winnerCount?: number) => void;
  executeCustomCommand: (serverId: string, channelId: string, trigger: string, argsText: string) => void;
}

/** Handles built-in & custom slash commands; returns `true` if execution short-circuited normal send. */
export async function tryExecuteSlashCommand({
  finalMessage,
  isDirectSpace,
  activeServer,
  activeChannel,
  currentUser,
  currentServerHost,
  onlineUsers,
  sendMessage,
  setInputText,
  setIsPollModalOpen,
  setIsLfgModalOpen,
  clearChannelMessages,
  createServerInvite,
  addReminder,
  createGiveaway,
  executeCustomCommand,
}: ExecuteChatSlashCommandParams): Promise<boolean> {
  if (!finalMessage.startsWith('/')) return false;

  const [rawCmd, ...args] = finalMessage.split(/\s+/);
  const cmd = rawCmd.toLowerCase();

  if (cmd === '/zar') {
    sendMessage(executeDiceRollCommand(args[0]));
    setInputText('');
    return true;
  }
  if (cmd === '/yazitura' || cmd === '/yazi-tura') {
    sendMessage(`🪙 **Yazı-Tura:** **${Math.random() < 0.5 ? 'Yazı' : 'Tura'}** geldi!`);
    setInputText('');
    return true;
  }
  if (cmd === '/anket' && !isDirectSpace) {
    setInputText('');
    setIsPollModalOpen(true);
    return true;
  }
  if (cmd === '/lfg' && !isDirectSpace) {
    setInputText('');
    setIsLfgModalOpen(true);
    return true;
  }
  if (cmd === '/temizle' && activeServer && activeChannel && !isDirectSpace) {
    clearChannelMessages(activeServer.id, activeChannel.id, Math.min(Math.max(parseInt(args[0] || '10', 10) || 10, 1), 100));
    setInputText('');
    return true;
  }
  if (cmd === '/davet' && activeServer && !isDirectSpace) {
    setInputText('');
    const inv = await createServerInvite(activeServer.id, 0, 0);
    if (inv?.code) {
      sendMessage(`🔗 **Sunucu Davet Linki:** ${resolvePublicServerOrigin(currentServerHost)}/?invite=${inv.code} (Kod: \`${inv.code}\`)`);
    }
    return true;
  }
  if (cmd === '/hatirlat') {
    const delayMs = parseReminderDurationMs((args[0] || '').toLowerCase());
    const text = args.slice(1).join(' ').trim();
    if (!delayMs || !text) {
      appToast('Kullanım: /hatirlat <süre> <mesaj> (Örn: /hatirlat 10dk Toplantı var · sn/dk/sa/g)', 'warning');
      return true;
    }
    addReminder(text, delayMs);
    appToast(`⏰ Hatırlatıcı kuruldu: "${text}"`, 'success');
    setInputText('');
    return true;
  }
  if (cmd === '/cekilis' && activeServer && activeChannel && !isDirectSpace) {
    const delayMs = parseReminderDurationMs((args[0] || '').toLowerCase());
    const prize = args.slice(1).join(' ').trim();
    if (!delayMs || !prize) {
      appToast('Kullanım: /cekilis <süre> <ödül> (Örn: /cekilis 5dk Steam Anahtarı)', 'warning');
      return true;
    }
    createGiveaway(prize, delayMs, 1);
    appToast(`🎁 Çekiliş başlatıldı: "${prize}"`, 'success');
    setInputText('');
    return true;
  }
  if (cmd === '/takim') {
    const teamCount = Math.max(2, Math.min(4, parseInt(args[0] || '2', 10) || 2));
    const participants =
      activeChannel?.type === 'voice'
        ? onlineUsers.filter((u) => u.currentVoiceChannelId === activeChannel.id).map((u) => u.username)
        : onlineUsers.filter((u) => u.status !== 'offline').map((u) => u.username);
    const names =
      participants.length >= 2
        ? participants
        : currentUser?.username
        ? [currentUser.username, ...args.slice(1).filter(Boolean)]
        : [];
    sendMessage(formatTeamSplitMarkdown(splitIntoBalancedTeams(names, teamCount)));
    setInputText('');
    return true;
  }
  if (cmd === '/yardim') {
    sendMessage('⚡ **Slash Komutları:** `/zar [NdM]`, `/yazitura`, `/anket`, `/lfg`, `/cekilis <süre> <ödül>`, `/takim [2|3|4]`, `/hatirlat <süre> <mesaj>`, `/temizle [sayı]`, `/davet`, `/yardim`');
    setInputText('');
    return true;
  }
  if (!isDirectSpace && activeServer && activeChannel && /^\/[a-zA-Z0-9_-]+/.test(cmd)) {
    const builtin = ['/zar', '/yazitura', '/yazi-tura', '/anket', '/lfg', '/cekilis', '/takim', '/hatirlat', '/temizle', '/davet', '/yardim'];
    if (!builtin.includes(cmd)) {
      executeCustomCommand(activeServer.id, activeChannel.id, cmd.slice(1), finalMessage.slice(cmd.length).trim());
    }
  }
  return false;
}
