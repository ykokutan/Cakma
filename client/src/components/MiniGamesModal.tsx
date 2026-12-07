import React, { useEffect, useRef, useState } from 'react';
import { Brush, Gamepad2, HelpCircle, Trophy, Type, X, Zap } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useWorkspace } from '../context/WorkspaceContext';
import {
  DRAW_COLORS,
  MiniGameDrawGuessPanel,
  paintStrokeOnCanvas,
  type DrawGuessPublicState,
  type DrawGuessStroke,
  type DrawStrokePoint,
} from './games/MiniGameDrawGuess';
import {
  MiniGameTriviaPanel,
  MiniGameTournamentPanel,
  MiniGameWordChainPanel,
  type RoomTournamentState,
  type TriviaPublicState,
  type WordChainRoomState,
} from './games/MiniGameQuizAndTournament';
import { MiniGameTypeRacerPanel, MiniGameXoxPanel } from './games/MiniGameXoxAndTypeRacer';

interface MiniGamesModalProps {
  channelId: string;
  onClose: () => void;
}

const SAMPLE_TEXTS = [
  'Discord ve TeamSpeak hibrit ses platformunda ultra düşük gecikmeli WebRTC ses kalitesi deneyimi.',
  'Hızlı koşan atın tozu seyrek düşer derler ama klavyede parmaklar rüzgar gibi esiyor.',
  'Yazılım geliştirmek bir heykeltıraşın mermeri ince ince yontup sanat eserine dönüştürmesine benzer.',
  'Teknoloji dünyasında en önemli kural hata yapmaktan korkmamak ve sürekli öğrenmeye devam etmektir.',
];

export const MiniGamesModal: React.FC<MiniGamesModalProps> = ({ channelId, onClose }) => {
  const { currentUser } = useAuth();
  const { socket, miniGameState, startMiniGame, joinMiniGame, sendMiniGameMove, resetMiniGame } = useWorkspace();
  const [activeTab, setActiveTab] = useState<'xox' | 'typeracer' | 'drawguess' | 'trivia' | 'wordchain' | 'tournament'>('xox');

  const [currentPrompt, setCurrentPrompt] = useState(SAMPLE_TEXTS[0]);
  const [typedText, setTypedText] = useState('');
  const [startTime, setStartTime] = useState<number | null>(null);
  const [wpm, setWpm] = useState(0);
  const [isCompleted, setIsCompleted] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const [drawState, setDrawState] = useState<DrawGuessPublicState | null>(null);
  const [secretWord, setSecretWord] = useState<string>('');
  const [guessText, setGuessText] = useState('');
  const [brushColor, setBrushColor] = useState<string>(DRAW_COLORS[0]);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const isDrawingRef = useRef(false);
  const currentStrokePointsRef = useRef<DrawStrokePoint[]>([]);

  const [triviaState, setTriviaState] = useState<TriviaPublicState | null>(null);
  const [selectedTriviaOpt, setSelectedTriviaOpt] = useState<number | null>(null);
  const [wordChainState, setWordChainState] = useState<WordChainRoomState | null>(null);
  const [wordChainInput, setWordChainInput] = useState('');
  const [wordChainError, setWordChainError] = useState<string | null>(null);
  const [tournamentState, setTournamentState] = useState<RoomTournamentState | null>(null);

  useEffect(() => {
    if (!socket) return;
    if (activeTab === 'trivia') {
      const onState = (st: TriviaPublicState) => {
        if (st?.channelId !== channelId) return;
        setTriviaState(st);
        if (!st.answeredUsers.includes(currentUser?.username || '')) setSelectedTriviaOpt(null);
      };
      socket.on('trivia_state', onState);
      socket.emit('trivia_get', { channelId });
      return () => { socket.off('trivia_state', onState); };
    }
    if (activeTab === 'wordchain') {
      const onWc = (st: WordChainRoomState) => { if (st?.channelId === channelId) { setWordChainState(st); setWordChainError(null); } };
      const onErr = (p: { channelId?: string; error?: string }) => { if (p?.channelId === channelId) setWordChainError(p.error || 'Geçersiz kelime.'); };
      socket.on('wordchain_state', onWc);
      socket.on('wordchain_error', onErr);
      socket.emit('wordchain_get', { channelId });
      return () => { socket.off('wordchain_state', onWc); socket.off('wordchain_error', onErr); };
    }
    if (activeTab === 'tournament') {
      const onTour = (st: RoomTournamentState) => { if (st?.channelId === channelId) setTournamentState(st); };
      socket.on('tournament_state', onTour);
      socket.emit('tournament_get', { channelId });
      return () => { socket.off('tournament_state', onTour); };
    }
  }, [socket, activeTab, channelId, currentUser?.username]);

  useEffect(() => {
    if (activeTab === 'xox' && !miniGameState) startMiniGame(channelId, 'xox');
  }, [activeTab, channelId, miniGameState, startMiniGame]);

  useEffect(() => {
    if (!socket || activeTab !== 'drawguess') return;
    const handleState = (state: DrawGuessPublicState) => {
      if (state.channelId !== channelId) return;
      setDrawState(state);
      if (state.drawerSocketId !== socket.id) setSecretWord('');
    };
    const handleSecret = ({ channelId: cid, word }: { channelId: string; word: string }) => { if (cid === channelId) setSecretWord(word); };
    const handleStroke = ({ channelId: cid, stroke }: { channelId: string; stroke: DrawGuessStroke }) => {
      if (cid !== channelId) return;
      const ctx = canvasRef.current?.getContext('2d');
      if (ctx) paintStrokeOnCanvas(ctx, stroke);
    };
    const handleClear = ({ channelId: cid }: { channelId: string }) => {
      if (cid !== channelId) return;
      const canvas = canvasRef.current;
      const ctx = canvas?.getContext('2d');
      if (canvas && ctx) ctx.clearRect(0, 0, canvas.width, canvas.height);
    };
    socket.on('drawguess_state', handleState);
    socket.on('drawguess_secret', handleSecret);
    socket.on('drawguess_stroke', handleStroke);
    socket.on('drawguess_clear', handleClear);
    socket.emit('drawguess_get', { channelId });
    return () => {
      socket.off('drawguess_state', handleState);
      socket.off('drawguess_secret', handleSecret);
      socket.off('drawguess_stroke', handleStroke);
      socket.off('drawguess_clear', handleClear);
    };
  }, [socket, activeTab, channelId]);

  const isDrawer = Boolean(drawState && socket && drawState.drawerSocketId === socket.id);

  const getCanvasPoint = (e: React.PointerEvent<HTMLCanvasElement>): DrawStrokePoint => {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    return {
      x: Math.round(((e.clientX - rect.left) * canvas.width) / Math.max(1, rect.width)),
      y: Math.round(((e.clientY - rect.top) * canvas.height) / Math.max(1, rect.height)),
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawer || drawState?.winnerName || !canvasRef.current) return;
    isDrawingRef.current = true;
    currentStrokePointsRef.current = [getCanvasPoint(e)];
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawingRef.current || !isDrawer || !canvasRef.current) return;
    const prev = currentStrokePointsRef.current[currentStrokePointsRef.current.length - 1];
    const pt = getCanvasPoint(e);
    currentStrokePointsRef.current.push(pt);
    const ctx = canvasRef.current.getContext('2d');
    if (ctx && prev) paintStrokeOnCanvas(ctx, { points: [prev, pt], color: brushColor, width: 4 });
  };

  const finishStroke = () => {
    if (!isDrawingRef.current) return;
    isDrawingRef.current = false;
    const points = currentStrokePointsRef.current;
    currentStrokePointsRef.current = [];
    if (points.length > 0 && socket && isDrawer) {
      socket.emit('drawguess_stroke', { channelId, stroke: { points, color: brushColor, width: 4 } });
    }
  };

  const handleSubmitGuess = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = guessText.trim();
    if (!clean || !socket || !drawState) return;
    socket.emit('drawguess_guess', { channelId, text: clean });
    setGuessText('');
  };

  const handleTypeChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    if (!startTime && val.length === 1) setStartTime(Date.now());
    setTypedText(val);
    if (val === currentPrompt) {
      setIsCompleted(true);
      const elapsedMinutes = (Date.now() - (startTime || Date.now())) / 60000;
      const wordCount = currentPrompt.split(/\s+/).length;
      setWpm(Math.round(wordCount / (elapsedMinutes || 0.01)));
    }
  };

  const handleResetTypeRacer = () => {
    const nextIdx = (SAMPLE_TEXTS.indexOf(currentPrompt) + 1) % SAMPLE_TEXTS.length;
    setCurrentPrompt(SAMPLE_TEXTS[nextIdx]);
    setTypedText('');
    setStartTime(null);
    setWpm(0);
    setIsCompleted(false);
    setTimeout(() => inputRef.current?.focus(), 100);
  };

  const board = miniGameState?.board || Array(9).fill(null);
  const isMyTurn =
    (miniGameState?.turn === 'X' && miniGameState?.players?.X === currentUser?.id) ||
    (miniGameState?.turn === 'O' && miniGameState?.players?.O === currentUser?.id) ||
    !miniGameState?.players?.O;

  const handleCellClick = (idx: number) => {
    if (board[idx] || miniGameState?.winner || !isMyTurn) return;
    sendMiniGameMove(channelId, idx);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-fade-in">
      <div
        className={`relative w-full ${activeTab === 'drawguess' ? 'max-w-2xl' : 'max-w-xl'} bg-[#12131a] border border-white/10 rounded-3xl shadow-2xl overflow-hidden text-white flex flex-col max-h-[90dvh]`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between p-5 border-b border-white/10 bg-white/[0.02] shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-2xl bg-purple-500/20 text-purple-400 flex items-center justify-center">
              <Gamepad2 className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-sm text-white flex items-center gap-2">
                Ses Odası Aktiviteleri &amp; Mini Oyunlar
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-purple-500/20 text-purple-300 font-bold">Canlı Çok Oyunculu</span>
              </h3>
              <p className="text-[11px] text-white/50">Arkadaşlarınızla muhabbet ederken eğlenceli oyunlar oynayın</p>
            </div>
          </div>
          <button type="button" onClick={onClose} className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-white/70 hover:text-white transition">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex border-b border-white/10 bg-white/[0.01] px-5 pt-2 overflow-x-auto no-scrollbar shrink-0">
          <button type="button" onClick={() => setActiveTab('xox')} className={`pb-3 px-4 text-xs font-bold transition border-b-2 flex items-center gap-2 whitespace-nowrap ${activeTab === 'xox' ? 'border-purple-500 text-purple-400' : 'border-transparent text-white/50 hover:text-white'}`}><span>❌⭕ XOX (Tic-Tac-Toe)</span></button>
          <button type="button" onClick={() => setActiveTab('typeracer')} className={`pb-3 px-4 text-xs font-bold transition border-b-2 flex items-center gap-2 whitespace-nowrap ${activeTab === 'typeracer' ? 'border-purple-500 text-purple-400' : 'border-transparent text-white/50 hover:text-white'}`}><Zap className="w-3.5 h-3.5 text-amber-400" /><span>⌨️ TypeRacer</span></button>
          <button type="button" onClick={() => setActiveTab('drawguess')} className={`pb-3 px-4 text-xs font-bold transition border-b-2 flex items-center gap-2 whitespace-nowrap ${activeTab === 'drawguess' ? 'border-emerald-400 text-emerald-300' : 'border-transparent text-white/50 hover:text-white'}`}><Brush className="w-3.5 h-3.5 text-emerald-400" /><span>🎨 Çiz &amp; Tahmin Et</span></button>
          <button type="button" onClick={() => setActiveTab('trivia')} className={`pb-3 px-4 text-xs font-bold transition border-b-2 flex items-center gap-2 whitespace-nowrap ${activeTab === 'trivia' ? 'border-cyan-400 text-cyan-300' : 'border-transparent text-white/50 hover:text-white'}`}><HelpCircle className="w-3.5 h-3.5 text-cyan-400" /><span>🧠 Bilgi Yarışması</span></button>
          <button type="button" onClick={() => setActiveTab('wordchain')} className={`pb-3 px-4 text-xs font-bold transition border-b-2 flex items-center gap-2 whitespace-nowrap ${activeTab === 'wordchain' ? 'border-amber-400 text-amber-300' : 'border-transparent text-white/50 hover:text-white'}`}><Type className="w-3.5 h-3.5 text-amber-400" /><span>🔤 Kelime Zinciri</span></button>
          <button type="button" onClick={() => setActiveTab('tournament')} className={`pb-3 px-4 text-xs font-bold transition border-b-2 flex items-center gap-2 whitespace-nowrap ${activeTab === 'tournament' ? 'border-yellow-400 text-yellow-300' : 'border-transparent text-white/50 hover:text-white'}`}><Trophy className="w-3.5 h-3.5 text-yellow-400" /><span>🏆 Turnuva</span></button>
        </div>

        <div className="p-5 sm:p-6 overflow-y-auto">
          {activeTab === 'xox' ? (
            <MiniGameXoxPanel channelId={channelId} currentUserId={currentUser?.id} miniGameState={miniGameState} board={board} onCellClick={handleCellClick} onReset={resetMiniGame} onJoin={joinMiniGame} />
          ) : activeTab === 'typeracer' ? (
            <MiniGameTypeRacerPanel currentPrompt={currentPrompt} typedText={typedText} isCompleted={isCompleted} wpm={wpm} inputRef={inputRef} onTypeChange={handleTypeChange} onReset={handleResetTypeRacer} />
          ) : activeTab === 'trivia' ? (
            <MiniGameTriviaPanel channelId={channelId} socket={socket} triviaState={triviaState} selectedTriviaOpt={selectedTriviaOpt} setSelectedTriviaOpt={setSelectedTriviaOpt} />
          ) : activeTab === 'wordchain' ? (
            <MiniGameWordChainPanel channelId={channelId} socket={socket} wordChainState={wordChainState} wordChainInput={wordChainInput} setWordChainInput={setWordChainInput} wordChainError={wordChainError} />
          ) : activeTab === 'tournament' ? (
            <MiniGameTournamentPanel channelId={channelId} socket={socket} tournamentState={tournamentState} />
          ) : (
            <MiniGameDrawGuessPanel
              channelId={channelId}
              socket={socket}
              drawState={drawState}
              isDrawer={isDrawer}
              secretWord={secretWord}
              brushColor={brushColor}
              setBrushColor={setBrushColor}
              guessText={guessText}
              setGuessText={setGuessText}
              canvasRef={canvasRef}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onFinishStroke={finishStroke}
              onSubmitGuess={handleSubmitGuess}
            />
          )}
        </div>
      </div>
    </div>
  );
};
