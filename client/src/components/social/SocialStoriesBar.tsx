import React from 'react';
import { Plus } from 'lucide-react';
import { t, type AppLanguage } from '../../utils/i18n';
import type { SocialStoryAuthorGroup } from '../../types';
import { AvatarView } from '../AvatarView';

interface SocialStoriesBarProps {
  language: AppLanguage;
  groups: SocialStoryAuthorGroup[];
  onAddStory: () => void;
  onOpenGroup: (groupIndex: number) => void;
}

export const SocialStoriesBar: React.FC<SocialStoriesBarProps> = ({
  language,
  groups,
  onAddStory,
  onOpenGroup,
}) => (
  <div
    data-testid="social-stories-bar"
    className="flex items-center gap-3 overflow-x-auto no-scrollbar py-2 px-1"
  >
    <button
      type="button"
      data-testid="social-add-story-btn"
      onClick={onAddStory}
      className="flex flex-col items-center gap-1.5 shrink-0 group"
    >
      <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-indigo-500/25 via-cyan-500/20 to-emerald-500/20 border border-dashed border-cyan-400/60 group-hover:border-cyan-300 flex items-center justify-center text-cyan-200 transition shadow-md">
        <Plus className="w-5 h-5" />
      </div>
      <span className="text-[11px] font-semibold text-white/80 max-w-[64px] truncate">
        {t(language, 'socialAddStory')}
      </span>
    </button>

    {groups.map((grp, idx) => (
      <button
        key={grp.author.username}
        type="button"
        data-testid="social-story-ring-btn"
        onClick={() => onOpenGroup(idx)}
        className="flex flex-col items-center gap-1.5 shrink-0 group"
      >
        <div
          className={`p-[2.5px] rounded-2xl transition group-hover:scale-105 ${
            grp.hasUnviewed
              ? 'bg-gradient-to-tr from-amber-400 via-rose-500 to-indigo-500 shadow-lg shadow-rose-500/20'
              : 'bg-white/20'
          }`}
        >
          <div className="w-12 h-12 rounded-[14px] overflow-hidden bg-[#0e121f] p-0.5 flex items-center justify-center">
            <AvatarView
              avatar={grp.author.avatar}
              alt={grp.author.username}
              fallback="👤"
              className="w-full h-full object-cover rounded-[11px]"
            />
          </div>
        </div>
        <span className="text-[11px] font-medium text-white/75 max-w-[64px] truncate">
          @{grp.author.username}
        </span>
      </button>
    ))}
  </div>
);
