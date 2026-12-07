import React, { useMemo, useState } from 'react';
import { X, Search, Inbox, AtSign, Hash, ArrowRight, Bookmark, Trash2, StickyNote, Pin, Tag, Plus } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useChat } from '../context/ChatContext';
import { useWorkspace } from '../context/WorkspaceContext';
import type { Message } from '../types';

interface GlobalInboxModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const GlobalInboxModal: React.FC<GlobalInboxModalProps> = ({ isOpen, onClose }) => {
  const { currentUser } = useAuth();
  const { messagesMap, servers, selectChannel } = useChat();
  const { bookmarkedMessages, toggleBookmarkMessage, bookmarkMeta, setBookmarkMeta, personalNotes, addPersonalNote, togglePinPersonalNote, deletePersonalNote } = useWorkspace();
  const [tab, setTab] = useState<'mentions' | 'bookmarks' | 'notes' | 'search'>('mentions');
  const [query, setQuery] = useState('');
  const [selectedTag, setSelectedTag] = useState('');
  const [editingMetaId, setEditingMetaId] = useState<string | null>(null);
  const [metaTagDraft, setMetaTagDraft] = useState('');
  const [metaNoteDraft, setMetaNoteDraft] = useState('');
  const [newNoteText, setNewNoteText] = useState('');

  const channelLookup = useMemo(() => {
    const map: Record<string, { serverId: string; serverName: string; channelName: string }> = {};
    for (const s of servers) {
      for (const c of s.channels) {
        map[c.id] = { serverId: s.id, serverName: s.name, channelName: c.name };
      }
    }
    return map;
  }, [servers]);

  const { allMessages, msgChannelMap } = useMemo(() => {
    const list: Array<{ channelId: string; msg: Message }> = [];
    const chMap: Record<string, string> = {};
    for (const [channelId, msgs] of Object.entries(messagesMap || {})) {
      for (const msg of msgs) {
        list.push({ channelId, msg });
        chMap[msg.id] = channelId;
      }
    }
    list.sort((a, b) => new Date(b.msg.timestamp).getTime() - new Date(a.msg.timestamp).getTime());
    return { allMessages: list, msgChannelMap: chMap };
  }, [messagesMap]);

  const mentionItems = useMemo(() => {
    const uname = (currentUser?.username || '').toLowerCase();
    if (!uname) return [];
    return allMessages
      .filter(({ msg }) => (msg.content || '').toLowerCase().includes(`@${uname}`))
      .slice(0, 60);
  }, [allMessages, currentUser?.username]);

  const searchResults = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    return allMessages
      .filter(
        ({ msg }) =>
          (msg.content || '').toLowerCase().includes(q) ||
          (msg.author?.username || '').toLowerCase().includes(q)
      )
      .slice(0, 80);
  }, [allMessages, query]);

  const bookmarkTags = useMemo(() => {
    const set = new Set<string>();
    for (const bm of bookmarkedMessages) {
      const t = bookmarkMeta[bm.id]?.tag?.trim();
      if (t) set.add(t);
    }
    return Array.from(set);
  }, [bookmarkedMessages, bookmarkMeta]);

  const bookmarkItems = useMemo(() => {
    const q = query.trim().toLowerCase();
    return bookmarkedMessages
      .filter((bm) => {
        const meta = bookmarkMeta[bm.id];
        if (selectedTag && meta?.tag !== selectedTag) return false;
        if (!q) return true;
        return (
          (bm.content || '').toLowerCase().includes(q) ||
          (bm.author?.username || '').toLowerCase().includes(q) ||
          (meta?.note || '').toLowerCase().includes(q) ||
          (meta?.tag || '').toLowerCase().includes(q)
        );
      })
      .map((bm) => ({
        channelId: bm.channelId || msgChannelMap[bm.id] || '',
        msg: bm,
      }));
  }, [bookmarkedMessages, bookmarkMeta, msgChannelMap, query, selectedTag]);

  const sortedNotes = useMemo(() => {
    const q = query.trim().toLowerCase();
    return [...personalNotes]
      .filter((n) => !q || n.text.toLowerCase().includes(q))
      .sort((a, b) => Number(b.pinned) - Number(a.pinned));
  }, [personalNotes, query]);

  if (!isOpen) return null;

  const items =
    tab === 'mentions' ? mentionItems : tab === 'bookmarks' ? bookmarkItems : searchResults;

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-md flex items-center justify-center p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl rounded-2xl bg-[#131620] border border-white/15 shadow-2xl overflow-hidden flex flex-col max-h-[82vh]"
      >
        <div className="px-5 py-3.5 border-b border-white/10 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Inbox className="w-4 h-4 text-cyan-400" />
            <h3 className="text-sm font-bold text-white">Gelen Kutusu, Yer İmleri &amp; Notlar</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            title="Gelen Kutusunu Kapat"
            aria-label="Gelen Kutusunu Kapat"
            className="p-1 rounded-lg hover:bg-white/10 text-white/60 hover:text-white transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-5 py-3 border-b border-white/10 flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setTab('mentions')}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition ${
              tab === 'mentions'
                ? 'bg-cyan-500 text-black'
                : 'bg-white/5 text-white/70 hover:bg-white/10'
            }`}
          >
            <AtSign className="w-3.5 h-3.5" />
            <span>Bahsedilmeler ({mentionItems.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('bookmarks')}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition ${
              tab === 'bookmarks'
                ? 'bg-cyan-500 text-black'
                : 'bg-white/5 text-white/70 hover:bg-white/10'
            }`}
          >
            <Bookmark className="w-3.5 h-3.5" />
            <span>Kaydedilenler ({bookmarkedMessages.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('notes')}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition ${
              tab === 'notes'
                ? 'bg-cyan-500 text-black'
                : 'bg-white/5 text-white/70 hover:bg-white/10'
            }`}
          >
            <StickyNote className="w-3.5 h-3.5" />
            <span>Kendime Notlar ({personalNotes.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('search')}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition ${
              tab === 'search'
                ? 'bg-cyan-500 text-black'
                : 'bg-white/5 text-white/70 hover:bg-white/10'
            }`}
          >
            <Search className="w-3.5 h-3.5" />
            <span>Tüm Kanallarda Ara</span>
          </button>
          {(tab === 'search' || tab === 'bookmarks' || tab === 'notes') && (
            <input
              type="text"
              autoFocus={tab === 'search'}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={
                tab === 'bookmarks'
                  ? 'Yer imi, etiket veya not ara...'
                  : tab === 'notes'
                  ? 'Notlarda ara...'
                  : 'Tüm sunucularda mesaj veya kullanıcı ara...'
              }
              className="flex-1 min-w-[200px] px-3 py-1.5 rounded-xl bg-black/40 border border-white/15 text-xs text-white placeholder:text-white/35 outline-none focus:border-cyan-400/60"
            />
          )}
        </div>

        {tab === 'bookmarks' && bookmarkTags.length > 0 && (
          <div className="px-5 py-2 border-b border-white/10 flex flex-wrap items-center gap-1.5 text-[11px]">
            <button
              type="button"
              onClick={() => setSelectedTag('')}
              className={`px-2 py-0.5 rounded-full border ${
                !selectedTag ? 'bg-cyan-500/20 border-cyan-400/50 text-cyan-200' : 'bg-white/5 border-white/10 text-white/60'
              }`}
            >
              Tümü
            </button>
            {bookmarkTags.map((tag) => (
              <button
                key={tag}
                type="button"
                onClick={() => setSelectedTag((prev) => (prev === tag ? '' : tag))}
                className={`px-2 py-0.5 rounded-full border flex items-center gap-1 ${
                  selectedTag === tag
                    ? 'bg-cyan-500/20 border-cyan-400/50 text-cyan-200'
                    : 'bg-white/5 border-white/10 text-white/60 hover:text-white'
                }`}
              >
                <Tag className="w-2.5 h-2.5" />
                <span>{tag}</span>
              </button>
            ))}
          </div>
        )}

        <div className="flex-1 overflow-y-auto p-4 space-y-2">
          {tab === 'notes' ? (
            <div className="space-y-3">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!newNoteText.trim()) return;
                  addPersonalNote(newNoteText);
                  setNewNoteText('');
                }}
                className="flex gap-2"
              >
                <input
                  type="text"
                  value={newNoteText}
                  maxLength={1000}
                  onChange={(e) => setNewNoteText(e.target.value)}
                  placeholder="Cihazlar arası senkron kişisel not yazın..."
                  className="flex-1 px-3 py-2 rounded-xl bg-black/40 border border-white/15 text-xs text-white placeholder:text-white/35 outline-none focus:border-cyan-400/60"
                />
                <button
                  type="submit"
                  disabled={!newNoteText.trim()}
                  className="px-3.5 py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 disabled:opacity-40 text-black text-xs font-bold flex items-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Ekle</span>
                </button>
              </form>

              {sortedNotes.length === 0 ? (
                <div className="py-10 text-center text-xs text-white/45">
                  Henüz kişisel not eklemediniz.
                </div>
              ) : (
                sortedNotes.map((note) => (
                  <div
                    key={note.id}
                    className={`p-3 rounded-xl border flex items-start justify-between gap-3 ${
                      note.pinned
                        ? 'bg-amber-500/10 border-amber-400/35'
                        : 'bg-white/[0.04] border-white/10'
                    }`}
                  >
                    <div className="min-w-0 flex-1 space-y-1">
                      <p className="text-xs text-white/90 whitespace-pre-wrap break-words">{note.text}</p>
                      <div className="text-[10px] text-white/40">
                        {new Date(note.createdAt).toLocaleString('tr-TR', {
                          day: '2-digit',
                          month: '2-digit',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => togglePinPersonalNote(note.id)}
                        className={`p-1.5 rounded-lg transition ${
                          note.pinned ? 'bg-amber-500/20 text-amber-300' : 'text-white/45 hover:text-white hover:bg-white/10'
                        }`}
                        title={note.pinned ? 'Sabitlemeyi kaldır' : 'Üste sabitle'}
                      >
                        <Pin className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => deletePersonalNote(note.id)}
                        className="p-1.5 rounded-lg text-white/45 hover:text-rose-300 hover:bg-rose-500/15 transition"
                        title="Notu sil"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          ) : items.length === 0 ? (
            <div className="py-12 text-center text-xs text-white/45">
              {tab === 'mentions'
                ? 'Henüz sizi etiketleyen (@) bir mesaj bulunmuyor.'
                : tab === 'bookmarks'
                ? 'Henüz kaydedilmiş yer imi mesajı bulunmuyor.'
                : query.trim()
                ? 'Aramanızla eşleşen mesaj bulunamadı.'
                : 'Aramak için yukarıya bir kelime yazın.'}
            </div>
          ) : (
            items.map(({ channelId, msg }) => {
              const loc = channelId ? channelLookup[channelId] : undefined;
              const meta = bookmarkMeta[msg.id];
              const isEditingMeta = editingMetaId === msg.id;
              return (
                <div
                  key={msg.id}
                  className="p-3 rounded-xl bg-white/[0.04] border border-white/10 hover:border-cyan-400/30 transition space-y-2"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 text-[11px] flex-wrap">
                        <span className="font-bold text-cyan-300">{msg.author?.username || 'Kullanıcı'}</span>
                        {loc && (
                          <span className="px-1.5 py-0.5 rounded bg-white/10 text-white/70 flex items-center gap-1">
                            <Hash className="w-2.5 h-2.5" />
                            {loc.serverName} / {loc.channelName}
                          </span>
                        )}
                        {meta?.tag && (
                          <span className="px-1.5 py-0.5 rounded bg-cyan-500/20 text-cyan-200 border border-cyan-400/30 flex items-center gap-1 text-[10px]">
                            <Tag className="w-2.5 h-2.5" />
                            {meta.tag}
                          </span>
                        )}
                        <span className="text-white/35">
                          {new Date(msg.timestamp).toLocaleString('tr-TR', {
                            hour: '2-digit',
                            minute: '2-digit',
                            day: '2-digit',
                            month: '2-digit',
                          })}
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-white/85 break-words whitespace-pre-wrap">
                        {msg.content || '[Ekli Dosya]'}
                      </p>
                      {meta?.note && !isEditingMeta && (
                        <div className="mt-1.5 px-2.5 py-1 rounded-lg bg-black/35 border border-white/10 text-[11px] text-amber-200/90">
                          📝 {meta.note}
                        </div>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {tab === 'bookmarks' && (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              if (isEditingMeta) {
                                setEditingMetaId(null);
                              } else {
                                setEditingMetaId(msg.id);
                                setMetaTagDraft(meta?.tag || '');
                                setMetaNoteDraft(meta?.note || '');
                              }
                            }}
                            className="px-2 py-1 rounded-lg bg-white/5 hover:bg-white/10 text-[11px] text-white/75"
                            title="Etiket / Not Ekle"
                          >
                            Not
                          </button>
                          <button
                            type="button"
                            onClick={() => toggleBookmarkMessage(msg)}
                            className="p-1.5 rounded-lg hover:bg-rose-500/20 text-white/45 hover:text-rose-300 transition"
                            title="Yer İminden Kaldır"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </>
                      )}
                      {loc && (
                        <button
                          type="button"
                          onClick={() => {
                            selectChannel(channelId);
                            onClose();
                          }}
                          className="px-2.5 py-1.5 rounded-lg bg-cyan-500/15 hover:bg-cyan-500/25 text-cyan-300 text-[11px] font-semibold flex items-center gap-1 transition"
                        >
                          <span>Git</span>
                          <ArrowRight className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  </div>
                  {tab === 'bookmarks' && isEditingMeta && (
                    <div className="flex flex-wrap gap-1.5 pt-2 border-t border-white/10">
                      <input
                        type="text"
                        value={metaTagDraft}
                        maxLength={32}
                        onChange={(e) => setMetaTagDraft(e.target.value)}
                        placeholder="Etiket (örn: önemli)"
                        className="w-32 px-2 py-1 rounded-lg bg-black/40 border border-white/15 text-[11px] text-white outline-none"
                      />
                      <input
                        type="text"
                        value={metaNoteDraft}
                        maxLength={240}
                        onChange={(e) => setMetaNoteDraft(e.target.value)}
                        placeholder="Kısa notunuz..."
                        className="flex-1 min-w-[160px] px-2 py-1 rounded-lg bg-black/40 border border-white/15 text-[11px] text-white outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          setBookmarkMeta(msg.id, { tag: metaTagDraft, note: metaNoteDraft });
                          setEditingMetaId(null);
                        }}
                        className="px-2.5 py-1 rounded-lg bg-cyan-500 text-black text-[11px] font-bold"
                      >
                        Kaydet
                      </button>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
