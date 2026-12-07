import type { Server, ServerAutomationRule, ServerPermission } from '../types.js';
import { isServerOwner } from '../utils/serverIdentity.js';

export const PRIVILEGED_ROLE_PERMS: ReadonlySet<ServerPermission> = new Set([
  'manage_server',
  'manage_roles',
  'manage_channels',
  'kick_members',
  'ban_members',
]);

export interface AutomationEvaluationInput {
  type: 'message' | 'member_join' | 'server_boosted' | 'ticket_created' | 'lfg_created';
  server: Server;
  username: string;
  userRole?: string;
  channelId?: string;
  content?: string;
  accountCreatedAtIso?: string;
  memberRoleIds?: string[];
  nowMs?: number;
}

export interface AutomationEvaluationResult {
  matchedRules: ServerAutomationRule[];
  blockMessage: boolean;
  blockReason?: string;
  timeoutMinutes?: number;
  warnReason?: string;
  assignRoleIds: string[];
  notices: Array<{ channelId: string; content: string }>;
  dmNotices: Array<{ username: string; content: string }>;
  webhookDispatches: Array<{
    url: string;
    event: string;
    ruleName: string;
    payload: Record<string, unknown>;
  }>;
}

const LINK_REGEX = /(https?:\/\/|discord\.gg\/|discord\.com\/invite\/|www\.)/i;

export function isSafeAutomationRegex(pattern: string): boolean {
  const clean = String(pattern || '').trim();
  if (!clean || clean.length > 120) return false;
  if (/\([^)]*[+*][^)]*\)[+*?]/.test(clean) || /(\.\*){3,}/.test(clean)) return false;
  try {
    new RegExp(clean, 'i');
    return true;
  } catch {
    return false;
  }
}

export function doesRuleMatchConditions(
  rule: ServerAutomationRule,
  input: AutomationEvaluationInput,
  nowMs: number
): boolean {
  const cond = rule.conditions;
  if (!cond) return true;
  if (cond.channelId && cond.channelId !== input.channelId) return false;
  if (cond.requiredRoleId) {
    const memberRoles =
      input.memberRoleIds ||
      input.server.members?.find((m) => m.username.toLowerCase() === input.username.trim().toLowerCase())?.roleIds ||
      [];
    if (!memberRoles.includes(cond.requiredRoleId)) return false;
  }
  if (cond.minAccountAgeDays && cond.minAccountAgeDays > 0) {
    const createdMs = input.accountCreatedAtIso ? Date.parse(input.accountCreatedAtIso) : NaN;
    if (!Number.isFinite(createdMs)) return false;
    const ageDays = (nowMs - createdMs) / 86_400_000;
    if (ageDays < cond.minAccountAgeDays) return false;
  }
  if (cond.keywordRegex) {
    if (!isSafeAutomationRegex(cond.keywordRegex)) return false;
    try {
      const re = new RegExp(cond.keywordRegex, 'i');
      if (!re.test(String(input.content || ''))) return false;
    } catch {
      return false;
    }
  }
  return true;
}

export function evaluateAutomationRules(
  input: AutomationEvaluationInput,
  rules: ServerAutomationRule[],
  spamTracker: Map<string, number[]>
): AutomationEvaluationResult {
  const result: AutomationEvaluationResult = {
    matchedRules: [],
    blockMessage: false,
    assignRoleIds: [],
    notices: [],
    dmNotices: [],
    webhookDispatches: [],
  };

  const nowMs = input.nowMs ?? Date.now();
  const unameLower = input.username.trim().toLowerCase();
  const isImmune = input.userRole === 'admin' || isServerOwner({ username: input.username }, input.server);

  const serverRules = rules.filter((r) => r.enabled && r.serverId === input.server.id);
  if (serverRules.length === 0) return result;

  let trackedStamps: number[] | null = null;
  if (input.type === 'message' && !isImmune) {
    const key = `${input.server.id}:${unameLower}`;
    const prev = spamTracker.get(key) || [];
    trackedStamps = [...prev.filter((ts) => nowMs - ts <= 120_000), nowMs];
    spamTracker.set(key, trackedStamps);
  }

  const contentLower = String(input.content || '').toLowerCase();

  for (const rule of serverRules) {
    let matched = false;
    if (input.type === 'member_join') matched = rule.triggerType === 'member_join';
    else if (input.type === 'server_boosted') matched = rule.triggerType === 'server_boosted';
    else if (input.type === 'ticket_created') matched = rule.triggerType === 'ticket_created';
    else if (input.type === 'lfg_created') matched = rule.triggerType === 'lfg_created';
    else if (input.type === 'message') {
      if (isImmune) continue;
      if (rule.triggerType === 'message_contains') {
        const keywords = (rule.keywords || []).map((k) => k.trim().toLowerCase()).filter(Boolean);
        matched = keywords.some((kw) => contentLower.includes(kw));
      } else if (rule.triggerType === 'link_posted') {
        matched = LINK_REGEX.test(input.content || '');
      } else if (rule.triggerType === 'spam_burst' && trackedStamps) {
        const limit = Math.max(2, Math.min(20, rule.spamCount || 5));
        const windowMs = Math.max(2, Math.min(120, rule.spamWindowSeconds || 8)) * 1000;
        matched = trackedStamps.filter((ts) => nowMs - ts <= windowMs).length >= limit;
      }
    }

    if (!matched || !doesRuleMatchConditions(rule, input, nowMs)) continue;
    result.matchedRules.push(rule);

    const steps =
      Array.isArray(rule.actions) && rule.actions.length > 0
        ? rule.actions.slice(0, 5)
        : [
            {
              actionType: rule.actionType,
              timeoutMinutes: rule.timeoutMinutes,
              roleId: rule.roleId,
              noticeChannelId: rule.noticeChannelId,
              noticeTemplate: rule.noticeTemplate,
              webhookUrl: rule.webhookUrl,
            },
          ];

    const renderTemplate = (rawTpl?: string, fallback?: string) => {
      const template = rawTpl?.trim() || fallback || '⚙️ **Otomasyon ({rule}):** @{user} için işlem uygulandı.';
      return template
        .replace(/\{user\}/g, input.username)
        .replace(/\{server\}/g, input.server.name)
        .replace(/\{rule\}/g, rule.name);
    };

    for (const step of steps) {
      if (step.actionType === 'delete_message' && input.type === 'message') {
        result.blockMessage = true;
        result.blockReason = `Otomasyon Kuralı (${rule.name}): Mesajınız otomatik olarak engellendi.`;
      } else if (step.actionType === 'timeout_user' && input.type === 'message') {
        result.blockMessage = true;
        result.timeoutMinutes = Math.max(1, Math.min(1440, step.timeoutMinutes || 5));
        result.blockReason = `Otomasyon Kuralı (${rule.name}): ${result.timeoutMinutes} dakika zaman aşımı uygulandı.`;
      } else if (step.actionType === 'warn_member') {
        result.warnReason = `Otomasyon Kuralı (${rule.name}) tetiklendi.`;
      } else if (step.actionType === 'assign_role' && step.roleId) {
        const role = (input.server.roles || []).find((r) => r.id === step.roleId);
        if (role && !role.isDefault && !role.permissions.some((p) => PRIVILEGED_ROLE_PERMS.has(p))) {
          if (!result.assignRoleIds.includes(role.id)) result.assignRoleIds.push(role.id);
        }
      } else if (step.actionType === 'send_channel_notice') {
        const chId = step.noticeChannelId || input.channelId;
        if (chId) result.notices.push({ channelId: chId, content: renderTemplate(step.noticeTemplate) });
      } else if (step.actionType === 'send_dm') {
        result.dmNotices.push({
          username: input.username,
          content: renderTemplate(
            step.noticeTemplate,
            '⚙️ **{server} Otomasyon ({rule}):** Etkinliğiniz kaydedildi.'
          ),
        });
      } else if (step.actionType === 'trigger_webhook' && step.webhookUrl) {
        result.webhookDispatches.push({
          url: step.webhookUrl,
          event: input.type,
          ruleName: rule.name,
          payload: {
            event: input.type,
            serverId: input.server.id,
            serverName: input.server.name,
            ruleName: rule.name,
            username: input.username,
            channelId: input.channelId,
            content: input.content ? input.content.slice(0, 300) : undefined,
          },
        });
      }
    }
  }

  return result;
}
