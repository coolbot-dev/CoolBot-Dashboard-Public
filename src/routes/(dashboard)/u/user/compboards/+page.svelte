<script lang="ts">
  import Compboard from '$lib/Compboard.svelte';
  import { onMount, onDestroy } from 'svelte';
  import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '$lib/components/ui/card';
  import { Button } from '$lib/components/ui/button';
  import { Badge } from '$lib/components/ui/badge';
  import { Skeleton } from '$lib/components/ui/skeleton';
  import { AlertCircle, Clock, CheckCircle2, XCircle, Loader2, Calendar, Undo2, Redo2, Share2, RotateCcw, Keyboard } from 'lucide-svelte';
  import * as Dialog from '$lib/components/ui/dialog';
  import * as Table from '$lib/components/ui/table';
  import DateTimePicker from '$lib/components/ui/date-time-picker.svelte';
  import { page } from '$app/state';

  // Loading states
  let isLoading = $state(true);
  let isLoadingHangar = $state(true);
  let userId: string | null = $state(null);
  let userName: string | null = $state(null);

  // Save state
  let saveStatus: 'saved' | 'not-saved' | 'saving' = $state('saved');
  let saveTimeout: ReturnType<typeof setTimeout> | null = null;
  let isSaving = false;
  let lastSyncTime: Date | null = $state(null);
  const SAVE_DEBOUNCE = 3000;

  // Undo/Redo history
  type BoardState = Array<{num: string, count: number}>;
  let history: BoardState[] = $state([]);
  let historyIndex: number = $state(-1);
  const MAX_HISTORY = 50;


  // Convert boardCounts to an array of {num, count}
  let boards: BoardState = $state([]);
  
  // Initialize boards
  function initializeBoards(boardCounts: Record<string, number>) {
    boards = Array.from({length: 7}, (_, i) => ({
      num: (i+1).toString(),
      count: boardCounts[(i+1).toString()] ?? 0
    }));
    // Save initial state to history
    saveToHistory();
  }

  // History management
  function saveToHistory() {
    // Remove any future history if we're not at the end
    if (historyIndex < history.length - 1) {
      history = history.slice(0, historyIndex + 1);
    }
    // Add new state
    history.push(JSON.parse(JSON.stringify(boards)));
    // Limit history size
    if (history.length > MAX_HISTORY) {
      history.shift();
    } else {
      historyIndex++;
    }
  }

  function undo() {
    if (historyIndex > 0) {
      historyIndex--;
      boards = JSON.parse(JSON.stringify(history[historyIndex]));
      markDirtyAndDebounceSave();
    }
  }

  function redo() {
    if (historyIndex < history.length - 1) {
      historyIndex++;
      boards = JSON.parse(JSON.stringify(history[historyIndex]));
      markDirtyAndDebounceSave();
    }
  }

  let canUndo = $derived(historyIndex > 0);
  let canRedo = $derived(historyIndex < history.length - 1);

  function getBoardsMap() {
    const map: Record<string, number> = {};
    for (const b of boards) map[b.num] = b.count;
    return map;
  }

  function markDirtyAndDebounceSave() {
    if (saveStatus !== 'not-saved' && saveStatus !== 'saving') {
      saveStatus = 'not-saved';
    }
    if (saveTimeout) clearTimeout(saveTimeout);
    saveTimeout = setTimeout(() => {
      triggerSave();
    }, SAVE_DEBOUNCE);
  }

  function addBoard(idx: number) {
    saveToHistory();
    boards[idx].count++;
    boards = [...boards];
    markDirtyAndDebounceSave();
  }

  function subBoard(idx: number) {
    if (boards[idx].count > 0) {
      saveToHistory();
      boards[idx].count--;
      boards = [...boards];
      markDirtyAndDebounceSave();
    }
  }

  function resetToZero() {
    if (boards.every(b => b.count === 0)) return;
    saveToHistory();
    boards = boards.map(b => ({ ...b, count: 0 }));
    markDirtyAndDebounceSave();
  }

  function setBoardCount(idx: number, value: number) {
    const numValue = Math.max(0, Math.floor(value) || 0);
    if (boards[idx].count === numValue) return;
    saveToHistory();
    boards[idx].count = numValue;
    boards = [...boards];
    markDirtyAndDebounceSave();
  }

  function checkmate() {
    saveToHistory();
    addBoard(0); addBoard(1); addBoard(2);
    // Don't save to history again - already saved
    boards = [...boards];
    markDirtyAndDebounceSave();
  }

  function orbituary() {
    saveToHistory();
    addBoard(3); addBoard(6);
    boards = [...boards];
    markDirtyAndDebounceSave();
  }

  function ruin() {
    saveToHistory();
    addBoard(4); addBoard(5);
    boards = [...boards];
    markDirtyAndDebounceSave();
  }

  function useSet() {
    if (boards.every(b => b.count > 0)) {
      saveToHistory();
      boards = boards.map(b => ({ ...b, count: b.count - 1 }));
      markDirtyAndDebounceSave();
    }
  }

  async function triggerSave() {
    if (isSaving || !userId) return;
    isSaving = true;
    saveStatus = 'saving';
    const boardMap = getBoardsMap();
    
    try {
      const response = await fetch('/api/save-compboards', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          userId: userId,
          boardMap: boardMap
        }),
      });
      
      const result = await response.json();
      
      if (response.ok && result.success) {
        saveStatus = 'saved';
        lastSyncTime = new Date();
      } else {
        saveStatus = 'not-saved'; // Save failed, keep as pending
      }
    } catch (error) {
      saveStatus = 'not-saved'; // Save failed, keep as pending
      console.error('[Compboards] Save error:', error);
    } finally {
      isSaving = false;
    }
  }

  // Shareable image
  async function generateShareableImage() {
    if (typeof document === 'undefined' || typeof window === 'undefined') return;
    
    const canvas = document.createElement('canvas');
    canvas.width = 1000;
    canvas.height = 500; // Reduced height since boards are smaller
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Background
    ctx.fillStyle = '#1a1a1a';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Title with user's name
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 36px sans-serif';
    ctx.textAlign = 'center';
    const titleText = userName ? `${userName}'s Compboards` : 'Compboards';
    ctx.fillText(titleText, canvas.width / 2, 60);

    // Compboard SVG template (complete version matching Compboard.svelte)
    const compboardSVG = (number: string) => {
      const uniqueId = number.replace(/\s/g, '');
      return `
      <svg width="120" height="160" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <filter id="shadow${uniqueId}" x="-10%" y="-10%" width="120%" height="120%"/>
          <linearGradient id="tanGrad${uniqueId}" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#e2c98a"/>
            <stop offset="100%" stop-color="#b1a47a"/>
          </linearGradient>
          <linearGradient id="grayGrad${uniqueId}" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stop-color="#4a4d51"/>
            <stop offset="100%" stop-color="#23272a"/>
          </linearGradient>
          <linearGradient id="edgeHL${uniqueId}" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#fff" stop-opacity="0.2"/>
            <stop offset="100%" stop-color="#fff" stop-opacity="0"/>
          </linearGradient>
          <clipPath id="stripeArea${uniqueId}">
            <polygon points="10,32 110,32 110,120 10,140"/>
          </clipPath>
        </defs>
        <g>
          <rect x="10" y="10" width="100" height="140" rx="8" fill="url(#grayGrad${uniqueId})" stroke="#333" stroke-width="3" filter="url(#shadow${uniqueId})"/>
          <rect x="10" y="10" width="100" height="22" rx="6" fill="url(#tanGrad${uniqueId})" stroke="#b1a47a" stroke-width="2"/>
          <rect x="10" y="10" width="100" height="8" rx="4" fill="url(#edgeHL${uniqueId})"/>
          <polygon points="28,22 32,16 36,22" fill="#b33"/>
          <polygon points="38,22 42,16 46,22" fill="#b33"/>
          <text x="12" y="28" font-size="4" font-family="IBM Plex Mono" fill="#b33" letter-spacing="1.2">INSERT THIS WAY UP</text>
          <rect x="18" y="5" width="10" height="8" rx="2" fill="#6b6652" stroke="#333"/>
          <rect x="52" y="5" width="10" height="8" rx="2" fill="#6b6652" stroke="#333"/>
          <rect x="92" y="5" width="10" height="8" rx="2" fill="#6b6652" stroke="#333"/>
          <g clip-path="url(#stripeArea${uniqueId})">
            <rect x="9.85781" y="32.03102" width="100" height="108" fill="url(#grayGrad${uniqueId})"/>
            <rect transform="rotate(45 104.127 38.7513)" x="44.12669" y="30.75127" width="120" height="16" fill="#6a1818"/>
            <rect transform="rotate(45 82.4375 65.5255)" x="15.4495" y="57.52553" width="133.976" height="16" fill="#6a1818"/>
            <rect transform="rotate(45 51.4939 85.0449)" x="-11.52248" y="77.04494" width="126.0328" height="16" fill="#6a1818"/>
            <rect transform="rotate(45 31.0998 108.903)" x="-28.90017" y="100.90274" width="120" height="16" fill="#6a1818"/>
            <rect transform="rotate(45 5.47468 127.215)" x="-54.52529" y="119.21496" width="120" height="16" fill="#6a1818"/>
          </g>
          <rect x="32" y="54" width="56" height="30" rx="3" fill="#111" stroke="#ff9900" stroke-width="2"/>
          <circle cx="34" cy="56" r="1.5" fill="#888" stroke="#222" stroke-width="0.5"/>
          <circle cx="86" cy="56" r="1.5" fill="#888" stroke="#222" stroke-width="0.5"/>
          <circle cx="34" cy="82" r="1.5" fill="#888" stroke="#222" stroke-width="0.5"/>
          <circle cx="86" cy="82" r="1.5" fill="#888" stroke="#222" stroke-width="0.5"/>
          <path d="m22,64c0,-1.08676 0.91324,-2 2,-2l6,0c1.08676,0 2,0.91324 2,2l0,4c0,1.08676 -0.91324,2 -2,2l-6,0c-1.08676,0 -2,-0.91324 -2,-2l0,-4z" stroke="#222" fill="#4cff4c"/>
          <polyline points="10,140 110,120" fill="none" stroke="#857b5a" stroke-width="1.2" opacity="0.7"/>
          <rect x="18" y="120" width="12" height="6" rx="1" fill="#23272a" opacity="0.2"/>
          <rect x="90" y="110" width="8" height="4" rx="1" fill="#23272a" opacity="0.2"/>
          <polygon points="10,140 110,120 110,150 10,150" fill="url(#tanGrad${uniqueId})" opacity="0.95"/>
          <rect x="10" y="145" width="100" height="5" fill="#b1a47a" opacity="0.7"/>
          <rect x="30" y="142" width="60" height="2" fill="#fff" opacity="0.08"/>
          <path d="m30,150q30,20 60,0" stroke="#7c6c4a" stroke-width="4" fill="none" filter="url(#shadow${uniqueId})"/>
          <path fill="url(#edgeHL${uniqueId})" d="m10.4819,17.01012c0,-4.34703 3.65297,-8 8,-8l84,0c4.34703,0 8,3.65297 8,8l0,124c0,4.34703 -3.65297,8 -8,8l-84,0c-4.34703,0 -8,-3.65297 -8,-8l0,-124z"/>
          <text x="60" y="75" font-size="18" font-family="IBM Plex Mono" fill="#ff9900" text-anchor="middle" font-weight="bold">${number}</text>
        </g>
      </svg>
    `;
    };

    // Function to load SVG as image
    const loadSVGAsImage = (svgString: string): Promise<HTMLImageElement> => {
      return new Promise((resolve, reject) => {
        const img = new Image();
        const svgBlob = new Blob([svgString], { type: 'image/svg+xml;charset=utf-8' });
        const url = URL.createObjectURL(svgBlob);
        img.onload = () => {
          URL.revokeObjectURL(url);
          resolve(img);
        };
        img.onerror = reject;
        img.src = url;
      });
    };

    // Boards grid with SVG icons
    // SVG is 120x160, so we'll use a smaller width and maintain aspect ratio
    const boardIconWidth = 80;
    const boardIconHeight = 80 * (160/120); // Maintain aspect ratio: 106.67
    const spacing = 25;
    const startX = (canvas.width - (7 * (boardIconWidth + spacing) - spacing)) / 2;
    const startY = 120;
    const countYOffset = 15; // Space between board and count

    // Draw board icons and counts
    for (let i = 0; i < boards.length; i++) {
      const board = boards[i];
      const x = startX + i * (boardIconWidth + spacing);
      const y = startY;
      
      try {
        // Load and draw SVG - full board at proper size
        const svgString = compboardSVG(board.num);
        const img = await loadSVGAsImage(svgString);
        ctx.drawImage(img, x, y, boardIconWidth, boardIconHeight);
        
        // Draw count below icon
        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 32px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(board.count.toString(), x + boardIconWidth / 2, y + boardIconHeight + countYOffset + 24);
      } catch (error) {
        console.error('Error loading SVG:', error);
        // Fallback: draw simple rectangle
        ctx.fillStyle = '#2a2a2a';
        ctx.fillRect(x, y, boardIconWidth, boardIconHeight);
        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 20px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(board.num, x + boardIconWidth / 2, y + boardIconHeight / 2);
        ctx.font = 'bold 32px sans-serif';
        ctx.fillText(board.count.toString(), x + boardIconWidth / 2, y + boardIconHeight + countYOffset + 24);
      }
    }

    // Footer
    ctx.fillStyle = '#888888';
    ctx.font = '14px sans-serif';
    ctx.fillText(`Generated on ${new Date().toLocaleDateString()}`, canvas.width / 2, canvas.height - 20);

    // Convert to blob and download
    canvas.toBlob((blob) => {
      if (!blob) return;
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `compboards-${new Date().toISOString().split('T')[0]}.png`;
      a.click();
      URL.revokeObjectURL(url);
    });
  }

  // Keyboard shortcuts
  let showKeyboardShortcuts = $state(false);
  const shortcuts = [
    { key: 'Ctrl+Z / Cmd+Z', action: 'Undo last change' },
    { key: 'Ctrl+Shift+Z / Cmd+Shift+Z', action: 'Redo last change' },
    { key: 'Ctrl+S / Cmd+S', action: 'Save immediately' },
    { key: 'Ctrl+Shift+I / Cmd+Shift+I', action: 'Generate shareable image' },
    { key: '1-7', action: 'Increment board 1-7' },
    { key: '?', action: 'Show keyboard shortcuts' },
  ];

  function handleKeyDown(e: KeyboardEvent) {
    // Don't trigger shortcuts when typing in inputs
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) {
      return;
    }

    if (typeof window === 'undefined') return;
    
    const isMac = navigator.platform.toUpperCase().indexOf('MAC') >= 0;
    const ctrlKey = isMac ? e.metaKey : e.ctrlKey;

    // Ctrl+Z / Cmd+Z - Undo
    if (ctrlKey && e.key === 'z' && !e.shiftKey) {
      e.preventDefault();
      undo();
      return;
    }

    // Ctrl+Shift+Z / Cmd+Shift+Z - Redo
    if (ctrlKey && e.key === 'z' && e.shiftKey) {
      e.preventDefault();
      redo();
      return;
    }

    // Ctrl+S / Cmd+S - Save immediately
    if (ctrlKey && e.key === 's') {
      e.preventDefault();
      if (saveTimeout) clearTimeout(saveTimeout);
      triggerSave();
      return;
    }

    // Ctrl+Shift+I / Cmd+Shift+I - Share image
    if (ctrlKey && e.shiftKey && e.key === 'I') {
      e.preventDefault();
      generateShareableImage();
      return;
    }

    // ? - Show shortcuts
    if (e.key === '?' && !ctrlKey) {
      e.preventDefault();
      showKeyboardShortcuts = true;
      return;
    }

    // 1-7 - Increment boards
    if (e.key >= '1' && e.key <= '7' && !ctrlKey && !e.shiftKey && !e.altKey) {
      const idx = parseInt(e.key) - 1;
      e.preventDefault();
      addBoard(idx);
      return;
    }
  }

  let fullSets = $derived(Math.min(...boards.map(b => b.count)));
  let canUseSet = $derived(boards.every(b => b.count > 0));
  let lowestBoardIdx = $derived(boards.reduce((minIdx, b, i, arr) => b.count < arr[minIdx].count ? i : minIdx, 0));
  let recommendedStation =
    $derived([0,1,2].includes(lowestBoardIdx) ? 'Checkmate'
    : [3,6].includes(lowestBoardIdx) ? 'Orbituary'
    : [4,5].includes(lowestBoardIdx) ? 'Ruin'
    : '');

  // Hangar status tracker logic
  let hangarStatus: string = $state('OFFLINE');
  let countdown: string = $state('');
  let circles: (string | null)[] = $state([null, null, null, null, null]);
  let scheduleRows: { status: string; time: string }[] = $state([]);
  let initialOpenTime: Date | null = null;
  let selectedDateTime: string = $state('');
  let showModal: boolean = $state(false);
  let modalScheduleRows: { status: string; time: string }[] = $state([]);
  let highlightedEventIndex: number = $state(-1);
  let hangarAvailable: boolean | null = $state(null);

  const OPEN_DURATION = 3900246;
  const CLOSE_DURATION = 7200453;
  const CYCLE_DURATION = OPEN_DURATION + CLOSE_DURATION;

  const thresholds = [
    { min: 0, max: 12*60*1000, colors: ['green', 'green', 'green', 'green', 'green'] },
    { min: 12*60*1000, max: 24*60*1000, colors: ['green', 'green', 'green', 'green', 'empty'] },
    { min: 24*60*1000, max: 36*60*1000, colors: ['green', 'green', 'green', 'empty', 'empty'] },
    { min: 36*60*1000, max: 48*60*1000, colors: ['green', 'green', 'empty', 'empty', 'empty'] },
    { min: 48*60*1000, max: 60*60*1000, colors: ['green', 'empty', 'empty', 'empty', 'empty'] },
    { min: 60*60*1000, max: 65*60*1000, colors: ['empty', 'empty', 'empty', 'empty', 'empty'] },
    { min: 65*60*1000, max: 89*60*1000, colors: ['red', 'red', 'red', 'red', 'red'] },
    { min: 89*60*1000, max: 113*60*1000, colors: ['green', 'red', 'red', 'red', 'red'] },
    { min: 113*60*1000, max: 137*60*1000, colors: ['green', 'green', 'red', 'red', 'red'] },
    { min: 137*60*1000, max: 161*60*1000, colors: ['green', 'green', 'green', 'red', 'red'] },
    { min: 161*60*1000, max: 185*60*1000, colors: ['green', 'green', 'green', 'green', 'red'] }
  ];

  function formatTime(ms: number): string {
    const minutes = Math.floor(ms / 1000 / 60);
    const seconds = Math.floor((ms / 1000) % 60);
    return `${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
  }

  function getNextStatusChange(currentTime: Date): { status: string; nextChangeTime: Date } {
    if (!initialOpenTime) return { status: 'OFFLINE', nextChangeTime: new Date() };
    const elapsedTimeSinceInitialOpen = currentTime.getTime() - initialOpenTime.getTime();
    const timeInCurrentCycle = elapsedTimeSinceInitialOpen % CYCLE_DURATION;
    if (timeInCurrentCycle < OPEN_DURATION) {
      return {
        status: 'ONLINE',
        nextChangeTime: new Date(currentTime.getTime() + (OPEN_DURATION - timeInCurrentCycle))
      };
    } else {
      const remainingCloseDuration = timeInCurrentCycle - OPEN_DURATION;
      return {
        status: 'OFFLINE',
        nextChangeTime: new Date(currentTime.getTime() + (CLOSE_DURATION - remainingCloseDuration))
      };
    }
  }

  function updateStatusAndCountdown(): void {
    if (!initialOpenTime) return;
    const now = new Date();
    const { status, nextChangeTime } = getNextStatusChange(now);
    hangarStatus = status;
    
    const updatedDate = new Date();
    const remainingTime = nextChangeTime.getTime() - updatedDate.getTime();
    const timeInCycle = (updatedDate.getTime() - (initialOpenTime ? initialOpenTime.getTime() : 0)) % CYCLE_DURATION;
    
    if (remainingTime <= 0) {
      updateStatusAndCountdown();
      generateScheduleTable();
    } else {
      countdown = formatTime(remainingTime);
    }
    
    const current = thresholds.find(t => timeInCycle >= t.min && timeInCycle < t.max);
    if (current) {
      circles = current.colors;
    }
  }

  function generateScheduleTable(): void {
    if (!initialOpenTime) return;
    const schedule: { status: string; time: string }[] = [];
    const now = new Date();
    const { status, nextChangeTime } = getNextStatusChange(now);

    let currentStatus = status === 'ONLINE' ? 'OFFLINE' : 'ONLINE';
    let currentTime = new Date(nextChangeTime.getTime());
    const maxEvents = 10;

    for (let i = 0; i < maxEvents; i++) {
      schedule.push({
        status: currentStatus,
        time: currentTime.toLocaleString()
      });
      if (currentStatus === 'ONLINE') {
        currentTime = new Date(currentTime.getTime() + OPEN_DURATION);
        currentStatus = 'OFFLINE';
      } else {
        currentTime = new Date(currentTime.getTime() + CLOSE_DURATION);
        currentStatus = 'ONLINE';
      }
    }
    scheduleRows = schedule;
  }

  function generateScheduleAroundTime(targetTime: Date): void {
    if (!initialOpenTime) return;
    const schedule: { status: string; time: string }[] = [];
    
    const elapsedTimeSinceInitialOpen = targetTime.getTime() - initialOpenTime.getTime();
    const timeInCurrentCycle = elapsedTimeSinceInitialOpen % CYCLE_DURATION;
    
    let nextChangeTime: Date;
    let nextStatus: string;
    
    if (timeInCurrentCycle < OPEN_DURATION) {
      nextStatus = 'OFFLINE';
      nextChangeTime = new Date(targetTime.getTime() + (OPEN_DURATION - timeInCurrentCycle));
    } else {
      nextStatus = 'ONLINE';
      const remainingCloseDuration = timeInCurrentCycle - OPEN_DURATION;
      nextChangeTime = new Date(targetTime.getTime() + (CLOSE_DURATION - remainingCloseDuration));
    }
    
    let workingTime = new Date(nextChangeTime.getTime());
    let workingStatus = nextStatus;
    const beforeEvents: { status: string; time: string }[] = [];
    
    for (let i = 0; i < 5; i++) {
      if (workingStatus === 'ONLINE') {
        workingTime = new Date(workingTime.getTime() - CLOSE_DURATION);
        workingStatus = 'OFFLINE';
      } else {
        workingTime = new Date(workingTime.getTime() - OPEN_DURATION);
        workingStatus = 'ONLINE';
      }
      beforeEvents.unshift({
        status: workingStatus,
        time: workingTime.toLocaleString()
      });
    }
    
    schedule.push(...beforeEvents);
    
    workingTime = new Date(nextChangeTime.getTime());
    workingStatus = nextStatus;
    
    for (let i = 0; i < 6; i++) {
      schedule.push({
        status: workingStatus,
        time: workingTime.toLocaleString()
      });
      
      if (workingStatus === 'ONLINE') {
        workingTime = new Date(workingTime.getTime() + OPEN_DURATION);
        workingStatus = 'OFFLINE';
      } else {
        workingTime = new Date(workingTime.getTime() + CLOSE_DURATION);
        workingStatus = 'ONLINE';
      }
    }
    
    modalScheduleRows = schedule;
    highlightedEventIndex = 4;
  }

  function openModal(): void {
    showModal = true;
  }

  function closeModal(): void {
    showModal = false;
    selectedDateTime = '';
    highlightedEventIndex = -1;
    modalScheduleRows = [];
  }

  function jumpToDateTime(): void {
    if (!selectedDateTime) return;
    const targetDate = new Date(selectedDateTime);
    if (isNaN(targetDate.getTime())) return;
    generateScheduleAroundTime(targetDate);
  }

  // Load data client-side
  async function loadData() {
    try {
      // Get user ID and name from API
      const sessionRes = await fetch('/api/get-session').catch(() => null);
      if (sessionRes?.ok) {
        const sessionData = await sessionRes.json();
        userId = sessionData.user?.id || null;
        userName = sessionData.user?.name || null;
      }

      // Load compboards data
      if (userId) {
        const compboardsRes = await fetch('/api/compboards-data', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ userId })
        });

        if (compboardsRes.ok) {
          const compboardsData = await compboardsRes.json();
          if (compboardsData.success) {
            initializeBoards(compboardsData.data);
          }
        }
      }

      // Load hangar data
      const hangarRes = await fetch('/api/hangar-status', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({})
      });

      if (hangarRes.ok) {
        const hangarData = await hangarRes.json();
        if (hangarData.success) {
          hangarAvailable = hangarData.data.hangarAvailable;
          if (hangarData.data.initialOpenTime) {
            initialOpenTime = new Date(hangarData.data.initialOpenTime);
          } else {
            initialOpenTime = new Date('2025-06-19T14:22:19.041-04:00');
          }
          
          // Set up hangar interval after data loads
          if (hangarAvailable !== false && initialOpenTime) {
            updateStatusAndCountdown();
            generateScheduleTable();
            if (interval) clearInterval(interval);
            interval = setInterval(() => {
              updateStatusAndCountdown();
              generateScheduleTable();
            }, 1000);
          }
        }
      }
    } catch (error) {
      console.error('Error loading data:', error);
    } finally {
      isLoading = false;
      isLoadingHangar = false;
    }
  }

  let interval: ReturnType<typeof setInterval> | undefined;
  onMount(() => {
    loadData();

    // Set up keyboard listeners (only on client)
    if (typeof window !== 'undefined') {
      window.addEventListener('keydown', handleKeyDown);
    }
  });

  onDestroy(() => {
    if (typeof window !== 'undefined') {
      window.removeEventListener('keydown', handleKeyDown);
    }
    if (interval) clearInterval(interval);
    if (saveTimeout) clearTimeout(saveTimeout);
  });

  let isResetting = $derived(circles.every(c => c === 'empty'));

  // Format sync status text
  let syncStatusText = $derived(
    saveStatus === 'saving'
      ? 'Saving...'
      : saveStatus === 'saved' && lastSyncTime
      ? `Saved: ${lastSyncTime.toLocaleTimeString()}`
      : saveStatus === 'saved'
      ? 'No changes made'
      : saveStatus === 'not-saved'
      ? 'Pending changes'
      : 'No changes made'
  );
</script>

<svelte:head>
  <title>Compboards - Dashboard</title>
</svelte:head>

<div class="space-y-6" style="width: 100%; max-width: 100vw; overflow-x: hidden; box-sizing: border-box;">
  <!-- Toolbar -->
  <div class="flex items-center justify-between flex-wrap gap-4">
    <div class="flex items-center gap-2">
      <Button
        variant="outline"
        size="sm"
        onclick={undo}
        disabled={!canUndo}
        title="Undo (Ctrl+Z / Cmd+Z)"
      >
        <Undo2 class="h-4 w-4" />
      </Button>
      <Button
        variant="outline"
        size="sm"
        onclick={redo}
        disabled={!canRedo}
        title="Redo (Ctrl+Shift+Z / Cmd+Shift+Z)"
      >
        <Redo2 class="h-4 w-4" />
      </Button>
      <Button
        variant="outline"
        size="sm"
        onclick={resetToZero}
        title="Reset all to 0 (Ctrl+R / Cmd+R)"
      >
        <RotateCcw class="h-4 w-4 mr-2" />
        Reset to 0
      </Button>
      <Button
        variant="outline"
        size="sm"
        onclick={generateShareableImage}
        title="Generate shareable image (Ctrl+Shift+S / Cmd+Shift+S)"
      >
        <Share2 class="h-4 w-4 mr-2" />
        Share Image
      </Button>
      <Button
        variant="outline"
        size="sm"
        onclick={() => showKeyboardShortcuts = true}
        title="Show keyboard shortcuts (?)"
      >
        <Keyboard class="h-4 w-4 mr-2" />
        Shortcuts
      </Button>
    </div>
    <div class="flex items-center gap-2 text-sm text-muted-foreground">
      {#if saveStatus === 'saving'}
        <Loader2 class="h-4 w-4 animate-spin" />
        <span>{syncStatusText}</span>
      {:else if saveStatus === 'saved'}
        <CheckCircle2 class="h-4 w-4 text-green-500" />
        <span>{syncStatusText}</span>
      {:else if saveStatus === 'not-saved'}
        <AlertCircle class="h-4 w-4 text-yellow-500" />
        <span>{syncStatusText}</span>
      {:else}
        <CheckCircle2 class="h-4 w-4 text-muted-foreground" />
        <span>{syncStatusText}</span>
      {/if}
    </div>
  </div>



  <div class="grid grid-cols-1 lg:grid-cols-3 gap-6">
    <!-- Compboards Tracker -->
    <Card class="lg:col-span-2">
      <CardHeader>
        <CardTitle>Compboard Collection</CardTitle>
      </CardHeader>
      <CardContent class="space-y-6">
        {#if isLoading}
          <!-- Skeleton Loading -->
          <div class="space-y-4">
            <div class="grid grid-cols-2 gap-4">
              <Skeleton class="h-20" />
              <Skeleton class="h-20" />
            </div>
            <div class="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
              {#each Array(7) as _}
                <Skeleton class="h-32" />
              {/each}
            </div>
          </div>
        {:else}
          <!-- Summary Stats -->
          <div class="grid grid-cols-2 gap-4">
            <div class="flex items-center gap-4 p-4 rounded-lg bg-muted/50">
              <div class="text-3xl font-bold text-primary">{fullSets}</div>
              <div>
                <div class="text-sm font-medium text-foreground">Full Sets</div>
                <div class="text-xs text-muted-foreground">Complete collections</div>
              </div>
            </div>
            {#if recommendedStation}
              <div class="flex items-center gap-4 p-4 rounded-lg bg-muted/50">
                <div class="text-lg font-semibold text-[#ffcc4d]">{recommendedStation}</div>
                <div>
                  <div class="text-sm font-medium text-foreground">Recommended</div>
                  <div class="text-xs text-muted-foreground">Next station to run</div>
                </div>
              </div>
            {/if}
          </div>

          <!-- Boards Grid -->
          <div class="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
            {#each boards as board, i}
              <div class="flex flex-col items-center gap-2 p-3 rounded-lg border bg-card">
                <div class="flex-shrink-0">
                  <Compboard number={board.num} />
                </div>
                <div class="text-center w-full">
                  <div class="flex items-center justify-center gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onclick={() => subBoard(i)}
                      disabled={board.count === 0}
                      class="h-7 w-7 p-0"
                    >
                      -
                    </Button>
                    <input
                      type="number"
                      min="0"
                      value={board.count}
                      onchange={(e) => {
                        const value = parseInt(e.currentTarget.value) || 0;
                        setBoardCount(i, value);
                      }}
                      onblur={(e) => {
                        const value = e.currentTarget.value;
                        if (value === '' || isNaN(parseInt(value))) {
                          e.currentTarget.value = board.count.toString();
                        } else {
                          setBoardCount(i, parseInt(value) || 0);
                        }
                      }}
                      class="w-16 text-center text-sm font-bold h-8 rounded-md border border-input bg-background px-2 py-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                    />
                    <Button
                      variant="outline"
                      size="sm"
                      onclick={() => addBoard(i)}
                      class="h-7 w-7 p-0"
                    >
                      +
                    </Button>
                  </div>
                </div>
              </div>
            {/each}
          </div>

          <!-- Quick Actions -->
          <div class="space-y-3">
            <div class="flex flex-wrap gap-2">
              <Button variant="outline" onclick={checkmate} class="flex-1 min-w-[120px]">
                Checkmate
              </Button>
              <Button variant="outline" onclick={orbituary} class="flex-1 min-w-[120px]">
                Orbituary
              </Button>
              <Button variant="outline" onclick={ruin} class="flex-1 min-w-[120px]">
                Ruin
              </Button>
            </div>
            <Button
              variant="destructive"
              onclick={useSet}
              disabled={!canUseSet}
              class="w-full"
            >
              Use Set
            </Button>
          </div>
        {/if}
      </CardContent>
    </Card>

    <!-- Hangar Status -->
    <Card>
      <CardHeader>
        <div class="flex items-center justify-between">
          <CardTitle>Executive Hangar Status</CardTitle>
          {#if !isLoadingHangar}
            {#if hangarStatus === 'ONLINE'}
              <Badge variant="default" class="bg-green-500/20 text-green-500 border-green-500/50">
                <CheckCircle2 class="h-3 w-3 mr-1" />
                ONLINE
              </Badge>
            {:else if hangarStatus === 'OFFLINE'}
              <Badge variant="default" class="bg-red-500/20 text-red-500 border-red-500/50">
                <XCircle class="h-3 w-3 mr-1" />
                OFFLINE
              </Badge>
            {:else if isResetting}
              <Badge variant="default" class="bg-yellow-500/20 text-yellow-500 border-yellow-500/50">
                RESETTING
              </Badge>
            {/if}
          {/if}
        </div>
        <CardDescription>
          {#if isLoadingHangar}
            Loading status...
          {:else if hangarAvailable === false}
            Status unavailable
          {:else if countdown}
            Next change in: {countdown}
          {/if}
        </CardDescription>
      </CardHeader>
      <CardContent class="space-y-6">
        {#if isLoadingHangar}
          <!-- Skeleton Loading -->
          <div class="space-y-4">
            <Skeleton class="h-4 w-full" />
            <Skeleton class="h-64 w-full" />
          </div>
        {:else if hangarAvailable === false}
          <div class="text-center py-8">
            <AlertCircle class="h-12 w-12 text-muted-foreground mx-auto mb-4 opacity-50" />
            <p class="text-sm text-muted-foreground">The executive hangar status is not available.</p>
            <p class="text-xs text-muted-foreground mt-2">This could be because a new patch was just released or the hangar is broken.</p>
          </div>
        {:else}
          <!-- Status Circles -->
          <div class="flex items-center justify-center gap-3">
            {#each circles as color, i}
              <div
                class="h-4 w-4 rounded-full border-2 border-border transition-colors"
                style="background-color: {color === 'green' ? '#43b963' : color === 'red' ? '#f44336' : 'transparent'}"
              ></div>
            {/each}
          </div>

          <!-- Schedule -->
          {#if scheduleRows.length > 0}
            <div class="space-y-3">
              <div class="flex items-center justify-between">
                <h3 class="text-sm font-semibold">Upcoming Events</h3>
                <Button variant="ghost" size="sm" onclick={openModal}>
                  <Calendar class="h-4 w-4 mr-2" />
                  Show Specific Time
                </Button>
              </div>
              <div class="rounded-md border max-h-[400px] overflow-y-auto">
                <Table.Root>
                  <Table.Header class="sticky top-0 bg-background">
                    <Table.Row>
                      <Table.Head class="w-[100px]">Status</Table.Head>
                      <Table.Head>Time</Table.Head>
                    </Table.Row>
                  </Table.Header>
                  <Table.Body>
                    {#each scheduleRows.slice(0, 6) as row}
                      <Table.Row>
                        <Table.Cell>
                          <Badge
                            variant={row.status === 'ONLINE' ? 'default' : 'secondary'}
                            class={row.status === 'ONLINE' ? 'bg-green-500/20 text-green-500 border-green-500/50' : ''}
                          >
                            {row.status}
                          </Badge>
                        </Table.Cell>
                        <Table.Cell class="text-sm text-muted-foreground">{row.time}</Table.Cell>
                      </Table.Row>
                    {/each}
                  </Table.Body>
                </Table.Root>
              </div>
            </div>
          {/if}
        {/if}
      </CardContent>
    </Card>
  </div>
</div>

<!-- Keyboard Shortcuts Modal -->
<Dialog.Root bind:open={showKeyboardShortcuts}>
  <Dialog.Content class="max-w-2xl">
    <Dialog.Header>
      <Dialog.Title>Keyboard Shortcuts</Dialog.Title>
      <Dialog.Description>
        Use these keyboard shortcuts to quickly navigate and perform actions.
      </Dialog.Description>
    </Dialog.Header>
    <div class="py-4">
      <div class="space-y-2">
        {#each shortcuts as shortcut}
          <div class="flex items-center justify-between p-3 rounded-lg border">
            <span class="text-sm text-muted-foreground">{shortcut.action}</span>
            <kbd class="px-2 py-1 text-xs font-semibold bg-muted rounded border">{shortcut.key}</kbd>
          </div>
        {/each}
      </div>
    </div>
    <Dialog.Footer>
      <Button variant="outline" onclick={() => showKeyboardShortcuts = false}>Close</Button>
    </Dialog.Footer>
  </Dialog.Content>
</Dialog.Root>

<!-- Time Jump Modal -->
<Dialog.Root bind:open={showModal}>
  <Dialog.Content class="max-w-lg">
    <Dialog.Header>
      <Dialog.Title>Status at Specific Time</Dialog.Title>
      <Dialog.Description>
        Select a date and time to see the hangar status and events around that time.
      </Dialog.Description>
    </Dialog.Header>
    <div class="space-y-4 py-4">
      <div class="flex gap-2">
        <DateTimePicker
          bind:value={selectedDateTime}
          placeholder="Select date and time"
          class="flex-1"
        />
        <Button onclick={jumpToDateTime}>Show Events</Button>
      </div>
      
      {#if modalScheduleRows.length > 0}
        <div class="rounded-md border max-h-[400px] overflow-y-auto">
          <Table.Root>
            <Table.Header class="sticky top-0 bg-background">
              <Table.Row>
                <Table.Head class="w-[100px]">Status</Table.Head>
                <Table.Head>Time</Table.Head>
              </Table.Row>
            </Table.Header>
            <Table.Body>
              {#each modalScheduleRows as row, index}
                <Table.Row class={index === 4 ? 'bg-muted/50' : ''}>
                  <Table.Cell>
                    <Badge
                      variant={row.status === 'ONLINE' ? 'default' : 'secondary'}
                      class={row.status === 'ONLINE' ? 'bg-green-500/20 text-green-500 border-green-500/50' : ''}
                    >
                      {row.status}
                    </Badge>
                    {#if index === 4}
                      <span class="ml-2 text-xs text-muted-foreground">← Selected time</span>
                    {/if}
                  </Table.Cell>
                  <Table.Cell class="text-sm text-muted-foreground">{row.time}</Table.Cell>
                </Table.Row>
              {/each}
            </Table.Body>
          </Table.Root>
        </div>
      {/if}
    </div>
    <Dialog.Footer>
      <Button variant="outline" onclick={closeModal}>Close</Button>
    </Dialog.Footer>
  </Dialog.Content>
</Dialog.Root>
