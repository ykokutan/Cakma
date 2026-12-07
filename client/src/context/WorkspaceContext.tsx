import { createContext, useContext } from 'react';
import type { AuthContextValue } from './AuthContext';
import type { ChatContextValue } from './ChatContext';
import type { SocialContextValue } from './SocialContext';
import type { VoiceContextValue } from './VoiceContext';
import type { SocketContextType } from './socketContextTypes';

export type WorkspaceContextValue = Omit<
  SocketContextType,
  | keyof AuthContextValue
  | keyof ChatContextValue
  | keyof VoiceContextValue
  | keyof SocialContextValue
>;

export const WorkspaceContext = createContext<WorkspaceContextValue | undefined>(undefined);

export const useWorkspace = (): WorkspaceContextValue => {
  const ctx = useContext(WorkspaceContext);
  if (!ctx) {
    throw new Error('useWorkspace must be used within SocketProvider');
  }
  return ctx;
};
