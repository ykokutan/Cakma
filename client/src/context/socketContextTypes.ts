import type { SocketAuthAndSocialSlice } from './types/authAndSocialSlice';
import type { SocketChatAndServerSlice } from './types/chatAndServerSlice';
import type { SocketVoiceAndMediaSlice } from './types/voiceAndMediaSlice';
import type { SocketWorkspaceAndAdminSlice } from './types/workspaceAndAdminSlice';

export { LIGHT_THEMES, type AdminDashboardData, type AdminSystemConfigInput, type RadioBotState, type UiThemeId } from './types/common';

export interface SocketContextType
  extends SocketAuthAndSocialSlice,
    SocketChatAndServerSlice,
    SocketVoiceAndMediaSlice,
    SocketWorkspaceAndAdminSlice {}
