const { createClient } = supabase

const debateClient = createClient(
    'https://cdzyyjqfblkiwlxgdnki.supabase.co',
    'sb_publishable_H3kC394WZBm-0DqQnUiVmQ_hGEIM7-D'
)

let currentRoom = null
let currentUser = null
let myRole = null
let messageSubscription = null
let timerInterval = null
let roomSubscription = null
let spectatorChannel = null
let spectatorCount = 0
let proVotes = 0
let conVotes = 0
let hasVoted = false
let myVote = null
let debateMessages = []
let lastMsgTimestamp = 0          // 最後一則訊息的時間戳
let fallbackPollingInterval = null
let isRealtimeHealthy = false
let isSoundEnabled = localStorage.getItem('debate_sound_enabled') !== 'false'
let lastPlayedTurnRole = null
let modalRadarChart = null
let sidebarRadarChart = null
const MAX_CROSS_QUESTIONS = 10

/* --- AI Judge Progress Polling --- */
let judgeProgressInterval = null;

function pollJudgeProgress(roomId) {
    if (judgeProgressInterval) return;
    
    judgeProgressInterval = setInterval(async () => {
        try {
            const res = await fetch(`/api/debate/judge_progress/${roomId}`);
            const data = await res.json();
            if (data.success && data.progress) {
                const p = data.progress;
                const completedCount = p.completed;
                const totalCount = p.total;
                const models = p.models.join(', ');
                let msgContent = `AI 裁判正在處理中... (${completedCount}/${totalCount})`;
                if (models) {
                    msgContent += ` [已完成: ${models}]`;
                }
                
                const existing = debateMessages.find(m => m.id === 'system-judge-progress');
                if (existing) {
                    existing.content = msgContent;
                    renderAllMessages();
                } else {
                    appendMessage({
                        id: 'system-judge-progress',
                        role: 'system',
                        content: msgContent
                    });
                }
                
                if (completedCount >= totalCount) {
                    clearInterval(judgeProgressInterval);
                    judgeProgressInterval = null;
                }
            }
        } catch (e) {
            console.error('Failed to poll judge progress:', e);
        }
    }, 2000);
}

function stopJudgeProgressPolling() {
    if (judgeProgressInterval) {
        clearInterval(judgeProgressInterval);
        judgeProgressInterval = null;
    }
    const idx = debateMessages.findIndex(m => m.id === 'system-judge-progress');
    if (idx !== -1) {
        debateMessages.splice(idx, 1);
        renderAllMessages();
    }
}

/* --- Web Audio Sound Cues & Radar Chart --- */
function playChimeSound() {
    if (!isSoundEnabled) return
    try {
        const ctx = new (window.AudioContext || window.webkitAudioContext)()
        const now = ctx.currentTime
        const osc1 = ctx.createOscillator()
        const gain1 = ctx.createGain()
        osc1.type = 'sine'
        osc1.frequency.setValueAtTime(659.25, now)
        gain1.gain.setValueAtTime(0.15, now)
        gain1.gain.exponentialRampToValueAtTime(0.001, now + 0.3)
        osc1.connect(gain1)
        gain1.connect(ctx.destination)
        osc1.start(now)
        osc1.stop(now + 0.3)

        const osc2 = ctx.createOscillator()
        const gain2 = ctx.createGain()
        osc2.type = 'sine'
        osc2.frequency.setValueAtTime(987.77, now + 0.12)
        gain2.gain.setValueAtTime(0.2, now + 0.12)
        gain2.gain.exponentialRampToValueAtTime(0.001, now + 0.5)
        osc2.connect(gain2)
        gain2.connect(ctx.destination)
        osc2.start(now + 0.12)
        osc2.stop(now + 0.5)
    } catch (e) {
        console.warn('[Debate Sound] Play chime error:', e)
    }
}

function playWarningTickSound() {
    if (!isSoundEnabled) return
    try {
        const ctx = new (window.AudioContext || window.webkitAudioContext)()
        const now = ctx.currentTime
        const osc = ctx.createOscillator()
        const gain = ctx.createGain()
        osc.type = 'triangle'
        osc.frequency.setValueAtTime(440, now)
        gain.gain.setValueAtTime(0.1, now)
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.1)
        osc.connect(gain)
        gain.connect(ctx.destination)
        osc.start(now)
        osc.stop(now + 0.1)
    } catch (e) {}
}

function toggleSound() {
    isSoundEnabled = !isSoundEnabled
    localStorage.setItem('debate_sound_enabled', isSoundEnabled)
    updateSoundToggleButton()
    if (isSoundEnabled) playChimeSound()
}

function updateSoundToggleButton() {
    const icon = document.getElementById('sound-toggle-icon')
    const text = document.getElementById('sound-toggle-text')
    if (icon) icon.textContent = isSoundEnabled ? 'volume_up' : 'volume_off'
    if (text) text.textContent = isSoundEnabled ? '音效: 開' : '音效: 關'
}

function renderRadarChart(canvasId, scores) {
    const canvas = document.getElementById(canvasId)
    if (!canvas || typeof Chart === 'undefined' || !scores) return

    const criteria = ['說服力', '論據', '邏輯', '回應', '表達']
    const proData = criteria.map(c => scores.pro?.[c] || 0)
    const conData = criteria.map(c => scores.con?.[c] || 0)

    const ctx = canvas.getContext('2d')
    if (canvasId === 'judge-modal-radar-chart' && modalRadarChart) {
        modalRadarChart.destroy()
        modalRadarChart = null
    } else if (canvasId === 'judge-sidebar-radar-chart' && sidebarRadarChart) {
        sidebarRadarChart.destroy()
        sidebarRadarChart = null
    }

    const isDark = document.documentElement.classList.contains('dark')
    const gridColor = isDark ? 'rgba(255, 255, 255, 0.15)' : 'rgba(0, 0, 0, 0.1)'
    const textColor = isDark ? '#e2e8f0' : '#475569'

    const newChart = new Chart(ctx, {
        type: 'radar',
        data: {
            labels: criteria,
            datasets: [
                {
                    label: '正方',
                    data: proData,
                    backgroundColor: 'rgba(58, 124, 165, 0.25)',
                    borderColor: '#3a7ca5',
                    borderWidth: 2,
                    pointBackgroundColor: '#3a7ca5',
                    pointBorderColor: '#fff',
                    pointHoverBackgroundColor: '#fff',
                    pointHoverBorderColor: '#3a7ca5'
                },
                {
                    label: '反方',
                    data: conData,
                    backgroundColor: 'rgba(217, 119, 6, 0.25)',
                    borderColor: '#d97706',
                    borderWidth: 2,
                    pointBackgroundColor: '#d97706',
                    pointBorderColor: '#fff',
                    pointHoverBackgroundColor: '#fff',
                    pointHoverBorderColor: '#d97706'
                }
            ]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            scales: {
                r: {
                    min: 0,
                    max: 10,
                    ticks: { stepSize: 2, color: textColor, backdropColor: 'transparent', font: { size: 10 } },
                    grid: { color: gridColor },
                    angleLines: { color: gridColor },
                    pointLabels: { color: textColor, font: { size: 11, weight: 'bold' } }
                }
            },
            plugins: {
                legend: {
                    position: 'top',
                    labels: { color: textColor, font: { size: 12, weight: 'bold' }, boxWidth: 12 }
                }
            }
        }
    })

    if (canvasId === 'judge-modal-radar-chart') {
        modalRadarChart = newChart
    } else if (canvasId === 'judge-sidebar-radar-chart') {
        sidebarRadarChart = newChart
    }
}

/* --- Draft Autosave & Validation Helpers --- */
function getDraftKey() {
    return 'debate_draft_' + (currentRoom ? currentRoom.id : '')
}

function saveDraft() {
    if (!currentRoom || !currentRoom.id || !myRole) return
    const input = document.getElementById('message-input')
    if (!input) return
    const val = input.value
    const key = getDraftKey()
    const statusLabel = document.getElementById('draft-status-label')
    if (val && val.trim().length > 0) {
        localStorage.setItem(key, val)
        if (statusLabel) statusLabel.classList.remove('hidden')
    } else {
        localStorage.removeItem(key)
        if (statusLabel) statusLabel.classList.add('hidden')
    }
}

function loadDraft() {
    if (!currentRoom || !currentRoom.id || !myRole) return
    const input = document.getElementById('message-input')
    if (!input) return
    const key = getDraftKey()
    const draft = localStorage.getItem(key)
    if (draft) {
        input.value = draft
        autoResize(input)
        updateCharCounter()
        const statusLabel = document.getElementById('draft-status-label')
        if (statusLabel) statusLabel.classList.remove('hidden')
    }
}

function clearDraft() {
    if (!currentRoom || !currentRoom.id) return
    localStorage.removeItem(getDraftKey())
    const statusLabel = document.getElementById('draft-status-label')
    if (statusLabel) statusLabel.classList.add('hidden')
}

function getMinCharLength() {
    if (!currentRoom) return 10
    const phase = currentRoom.phase || 'opening'
    return (phase === 'opening' || phase === 'closing') ? 10 : 5
}

function updateCharCounter() {
    const input = document.getElementById('message-input')
    const counter = document.getElementById('char-counter')
    const label = document.getElementById('char-count-label')
    if (!input || !counter) return
    const content = input.value.trim()
    const minLen = getMinCharLength()
    const phaseName = (!currentRoom || currentRoom.phase === 'cross_exam') ? '質詢' : '申論／結論'
    if (label) {
        label.innerHTML = `<span class="material-symbols-outlined text-[12px]">info</span><span>發言門檻：${phaseName}至少 ${minLen} 字</span>`
    }
    counter.textContent = `${content.length} 字`
    if (content.length > 0 && content.length < minLen) {
        counter.className = 'font-mono text-red-500 font-bold'
    } else {
        counter.className = 'font-mono text-[var(--Text-Muted)]'
    }
}

function handleInputEvent(el) {
    autoResize(el)
    updateCharCounter()
    saveDraft()
    hideMessageError()
}

function showMessageError(msg) {
    const toast = document.getElementById('message-error-toast')
    const text = document.getElementById('message-error-text')
    if (toast && text) {
        text.innerHTML = `<span class="material-symbols-outlined text-sm">error</span><span>${escapeHtml(msg)}</span>`
        toast.classList.remove('hidden')
    }
}

function hideMessageError() {
    const toast = document.getElementById('message-error-toast')
    if (toast) toast.classList.add('hidden')
}

async function initDebateRoom(roomId) {
    const urlParams = new URLSearchParams(window.location.search)
    const isInvite = urlParams.get('invite') === '1'

    try {
        const userRes = await fetch('/get_current_user')
        const userData = await userRes.json()
        if (userData.logged_in) {
            currentUser = userData
        } else if (isInvite) {
            // Invite link requires login — redirect to login page, then back to room
            window.location.href = '/login_page?redirect=' + encodeURIComponent('/debate_room/' + roomId)
            return
        }
    } catch (e) {
        console.error('Auth check failed:', e)
        if (isInvite) {
            window.location.href = '/login_page?redirect=' + encodeURIComponent('/debate_room/' + roomId)
            return
        }
    }

    try {
        const res = await fetch('/api/debate/get_room', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ room_id: roomId })
        })
        const data = await res.json()

        if (!data.room) {
            document.getElementById('chat-messages').innerHTML = `
                <div class="text-center py-10">
                    <span class="material-symbols-outlined text-4xl text-[var(--Text-Muted)]">error</span>
                    <p class="mt-4 text-[var(--Text-Muted)]">找不到此辯論房間</p>
                    <a href="/debate_lobby" class="btn-primary inline-flex mt-4">返回大廳</a>
                </div>
            `
            return
        }

        currentRoom = data.room
        proVotes = currentRoom.spectator_pro_votes || 0
        conVotes = currentRoom.spectator_con_votes || 0
        updateSentimentBarUI()

        document.getElementById('topic-id-display').textContent = currentRoom.topic_id

        // Load article topic for display and AI judge prompt
        if (currentRoom.topic_id) {
            loadDebateTopic(currentRoom.topic_id)
        }

        const statusBadge = document.getElementById('room-status-badge')
        if (currentRoom.status === 'completed') {
            statusBadge.innerHTML = `
                <span class="material-symbols-outlined text-sm text-green-500">check_circle</span>
                <span class="text-green-500">已結束</span>
            `
        } else if (currentRoom.status === 'active') {
            statusBadge.innerHTML = `
                <span class="material-symbols-outlined text-sm">radio_button_checked</span>
                <span>進行中</span>
            `
        } else if (currentRoom.status === 'waiting') {
            statusBadge.innerHTML = `
                <span class="material-symbols-outlined text-sm text-yellow-500">hourglass_empty</span>
                <span class="text-yellow-500">等待對手</span>
            `
        }

        if (currentUser && (currentUser.user_id === currentRoom.pro_user_id || currentUser.username === currentRoom.pro_user_id)) {
            myRole = 'pro'
        } else if (currentUser && (currentUser.user_id === currentRoom.con_user_id || currentUser.username === currentRoom.con_user_id)) {
            myRole = 'con'
        }

        // Handle non-participants: join waiting room or redirect to spectate
        if (!currentUser || !myRole) {
            console.log('[debate] Non-participant check:', { status: currentRoom.status, hasUser: !!currentUser })
            if (currentRoom.status === 'waiting' && currentUser) {
                // Room is waiting for opponent — auto-join as the open side
                try {
                    const joinRes = await fetch('/api/debate/join_custom_room', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ room_id: roomId })
                    })
                    const joinData = await joinRes.json()
                    console.log('[debate] Auto-join result:', joinData)
                    if (joinData.success) {
                        // Reload so role gets set correctly
                        window.location.reload()
                        return
                    }
                } catch (e) {
                    console.error('[debate] Auto-join failed:', e)
                }
            }
            // Fallback: redirect to spectate
            console.log('[debate] Auto-join not applicable, redirecting to spectate')
            const spectateUrl = `/debate_room/${roomId}/spectate`
            if (window.location.pathname !== spectateUrl && !window.location.pathname.endsWith('/spectate')) {
                window.location.href = spectateUrl
                return
            }
        }

        updateRoleBadge()

        loadPlayers()
        subscribeToMessages(roomId)
        subscribeToRoom(roomId)
        subscribeSpectatorChannel(roomId)

        if (currentRoom.status === 'waiting') {
            // Show waiting message with 9-letter invite code & URL link
            const chatContainer = document.getElementById('chat-messages')
            const inviteUrl = `${window.location.origin}/debate_room/${roomId}?invite=1`
            const inviteCode = currentRoom.invite_code || ''
            const isPrivate = currentRoom.visibility === 'private'
            if (chatContainer) {
                chatContainer.innerHTML = `
                    <div class="flex-1 flex flex-col items-center justify-center py-10 px-4 text-center">
                        <span class="material-symbols-outlined text-5xl text-[var(--Primary)] animate-bounce mb-2">hourglass_empty</span>
                        <p class="text-xl font-bold text-[var(--Text)]">等待對手加入中...</p>
                        <p class="mt-1 text-xs text-[var(--Text-Muted)]">${isPrivate ? '🔒 私人房間 — 僅可透過邀請碼或連結加入' : '🌐 公開房間 — 大廳列表中可見，亦可用邀請碼加入'}</p>
                        
                        <!-- 9-letter Invite Code Card -->
                        <div class="mt-6 p-4 rounded-2xl bg-[var(--Primary-10)] border border-[var(--Primary-30)] max-w-sm w-full shadow-sm">
                            <p class="text-xs font-bold text-[var(--Primary)] uppercase tracking-wider mb-1 flex items-center justify-center gap-1">
                                <span class="material-symbols-outlined text-sm">key</span>
                                房間邀請碼
                            </p>
                            <div class="text-3xl md:text-4xl font-mono font-black text-[var(--Text)] tracking-wider py-1 select-all">
                                ${escapeHtml2(inviteCode)}
                            </div>
                            <button onclick="copyInviteCodeText('${escapeHtml2(inviteCode)}', this)"
                                    class="btn-primary w-full mt-3 !py-2 text-xs font-bold flex items-center justify-center gap-1.5">
                                <span class="material-symbols-outlined text-sm">content_copy</span>
                                複製 9 位邀請碼
                            </button>
                        </div>

                        <!-- Full URL Link -->
                        <div class="mt-4 flex gap-2 items-center max-w-md w-full">
                            <input type="text"
                                   class="flex-1 px-3 py-1.5 text-xs rounded-lg border border-[var(--Card-Border)] bg-[var(--Background)] text-[var(--Text-Muted)] select-all cursor-text font-mono truncate"
                                   value="${inviteUrl}" onclick="this.select()" readonly>
                            <button onclick="copyRoomInviteLink('${escapeHtml2(inviteUrl)}', this)"
                                    class="btn-secondary !px-3 !py-1.5 text-xs flex items-center gap-1 flex-shrink-0 font-bold">
                                <span class="material-symbols-outlined text-sm">link</span>
                                複製網址
                            </button>
                        </div>
                    </div>
                `
            }
            // Hide message input area
            const inputArea = document.getElementById('message-input-area')
            if (inputArea) inputArea.classList.add('hidden')
        } else {
            loadExistingMessages()
            updatePhaseIndicator(currentRoom.phase, currentRoom.status)
            // 剛進入房間且為進行中 → 顯示申論階段視窗
            if (currentRoom.phase === 'opening') {
                setTimeout(() => showPhaseTransition('opening'), 300)
            }
            startTimer()
            loadJudgment(roomId)
        }
    } catch (e) {
        console.error('Failed to load room:', e)
        document.getElementById('chat-messages').innerHTML = `
            <div class="text-center py-10">
                <span class="material-symbols-outlined text-4xl text-red-400">error</span>
                <p class="mt-4 text-red-400 text-sm">載入房間失敗</p>
            </div>
        `
    }
}

async function loadDebateTopic(topicId) {
    const display = document.getElementById('debate-topic-display')
    const title = document.getElementById('debate-topic-title')
    const snippet = document.getElementById('debate-topic-snippet')
    const img = document.getElementById('debate-topic-image')

    if (!display || !title || !snippet || !img) return

    // Handle custom topics (no article to fetch)
    if (typeof topicId === 'string' && topicId.startsWith('custom_')) {
        if (currentRoom && currentRoom.custom_topic_title) {
            title.textContent = currentRoom.custom_topic_title
            title.href = '#'  // No article link for custom topics
            title.style.cursor = 'default'
            snippet.textContent = currentRoom.custom_topic_description || ''
            img.classList.add('hidden')
            display.classList.remove('hidden')
        }
        return
    }

    try {
        const res = await fetch('/get_article_content', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ article_id: String(topicId) })
        })
        const article = await res.json()

        if (article && article.title) {
            title.textContent = article.title
            title.href = `/forum_article/${article.id}`
            title.style.cursor = 'pointer'

            // Strip markdown for plain-text snippet
            const plainContent = article.content
                ? article.content.replace(/[#*`>\[\]()]/g, '').substring(0, 200)
                : ''
            snippet.textContent = plainContent

            // Render article image if available
            if (article.imgs && article.imgs.length > 0) {
                img.src = article.imgs[0]
                img.classList.remove('hidden')
            } else {
                img.classList.add('hidden')
            }

            // Store article poll options for role labels update
            if (article.poll && article.poll.options && article.poll.options.length >= 2) {
                window.debatePollOptions = {
                    pro: article.poll.options[0].text,
                    con: article.poll.options[1].text
                }
                updateDebateRoleDescriptions()
            }

            display.classList.remove('hidden')
        }
    } catch (e) {
        console.error('Failed to load debate topic:', e)
    }
}

function updateDebateRoleDescriptions() {
    if (!window.debatePollOptions) return
    const proLabel = document.getElementById('pro-stance-label')
    const conLabel = document.getElementById('con-stance-label')
    if (proLabel) {
        proLabel.textContent = `主張「${window.debatePollOptions.pro}」立場`
    }
    if (conLabel) {
        conLabel.textContent = `主張「${window.debatePollOptions.con}」立場`
    }
}

function renderPlayerRankBadge(cardId, nameId, stats) {
    const nameEl = document.getElementById(nameId)
    if (!nameEl || !stats || !stats.rank) return
    let badgeEl = nameEl.parentNode.querySelector('.player-rank-badge')
    if (!badgeEl) {
        badgeEl = document.createElement('div')
        nameEl.parentNode.appendChild(badgeEl)
    }
    const r = stats.rank
    badgeEl.className = `player-rank-badge inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold mt-1 ${r.bg || 'bg-slate-500/10'} ${r.color || 'text-slate-400'}`
    badgeEl.innerHTML = `<span class="material-symbols-outlined text-xs">${r.icon || 'workspace_premium'}</span><span>${r.title} (${stats.elo})</span>`

    // Render streak if streak >= 2
    let streakEl = nameEl.parentNode.querySelector('.player-streak-badge')
    if (stats.streak && stats.streak >= 2) {
        if (!streakEl) {
            streakEl = document.createElement('div')
            nameEl.parentNode.appendChild(streakEl)
        }
        streakEl.className = 'player-streak-badge inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full text-[10px] font-bold mt-1 bg-red-500/10 text-red-500 border border-red-500/20 ml-1.5'
        streakEl.innerHTML = `<span class="material-symbols-outlined text-[10px] animate-pulse">local_fire_department</span><span>${stats.streak} 連勝</span>`
    } else {
        if (streakEl) {
            streakEl.remove()
        }
    }
}

async function loadPlayers() {
    if (currentRoom.pro_user_id) {
        try {
            const res = await fetch(`/get_user_profile/${currentRoom.pro_user_id}`)
            const data = await res.json()
            const name = data.exists ? data.username : '正方辯手'
            const initial = data.exists ? data.initial : '正'
            document.getElementById('pro-name').textContent = name
            const proCard = document.getElementById('pro-player-card')
            const av = proCard.querySelector('.rounded-full')
            if (av) av.textContent = initial

            // Fetch ELO stats
            const statsRes = await fetch(`/api/debate/user_stats/${currentRoom.pro_user_id}`)
            const stats = await statsRes.json()
            renderPlayerRankBadge('pro-player-card', 'pro-name', stats)
        } catch (e) {
            document.getElementById('pro-name').textContent = '正方辯手'
        }
    }

    if (currentRoom.con_user_id) {
        try {
            const res = await fetch(`/get_user_profile/${currentRoom.con_user_id}`)
            const data = await res.json()
            const name = data.exists ? data.username : '反方辯手'
            const initial = data.exists ? data.initial : '反'
            document.getElementById('con-name').textContent = name
            const conCard = document.getElementById('con-player-card')
            const av = conCard.querySelector('.rounded-full')
            if (av) av.textContent = initial

            // Fetch ELO stats
            const statsRes = await fetch(`/api/debate/user_stats/${currentRoom.con_user_id}`)
            const stats = await statsRes.json()
            renderPlayerRankBadge('con-player-card', 'con-name', stats)
        } catch (e) {
            document.getElementById('con-name').textContent = '反方辯手'
        }
    }

    updateTurnIndicator()
}

async function loadExistingMessages() {
    if (!currentRoom) return
    try {
        const res = await fetch('/api/debate/messages', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ room_id: currentRoom.id })
        })
        const data = await res.json()
        const container = document.getElementById('chat-messages')

        if (data.messages && data.messages.length > 0) {
            debateMessages = []
            container.innerHTML = ''
            data.messages.forEach(msg => appendMessage(msg))
            updateQuestionCounter()
        } else {
            container.innerHTML = `
                <div class="text-center text-[var(--Text-Muted)] text-sm py-4">
                    <span class="material-symbols-outlined align-middle text-sm">forum</span>
                    辯論即將開始，等待雙方就位...
                </div>
            `
        }
        container.scrollTop = container.scrollHeight
    } catch (e) {
        console.error('Failed to load messages:', e)
    }
}

function computeMessageBadges(messages) {
    let currentPhase = 'opening'
    let openingProDone = false
    let openingConDone = false
    let crossQuestioner = 'pro'
    let proQCount = 0
    let conACount = 0
    let conQCount = 0
    let proACount = 0

    const badges = {}

    for (let i = 0; i < messages.length; i++) {
        const msg = messages[i]
        const role = msg.role
        const content = msg.content || ''

        if (role === 'system') {
            if (currentPhase === 'opening') {
                if (content.includes('正方已超時')) openingProDone = true
                if (content.includes('反方已超時')) openingConDone = true
                if (content.includes('質詢') || (openingProDone && openingConDone)) {
                    currentPhase = 'cross_exam'
                    crossQuestioner = 'pro'
                }
            } else if (currentPhase === 'cross_exam') {
                if (content.includes('反方質詢') || content.includes('正方已結束質詢') || (content.includes('正方已超時') && crossQuestioner === 'pro')) {
                    crossQuestioner = 'con'
                } else if (content.includes('結論') || content.includes('反方已結束質詢') || (content.includes('反方已超時') && crossQuestioner === 'con')) {
                    currentPhase = 'closing'
                }
            }
            continue
        }

        if (currentPhase === 'opening') {
            if (role === 'pro') {
                if (!openingProDone) {
                    openingProDone = true
                    badges[i] = { type: 'pro_opening', text: '正方申論', icon: 'campaign', colorClass: 'bg-blue-500/20 text-blue-300 border-blue-500/30' }
                } else {
                    currentPhase = 'cross_exam'
                    crossQuestioner = 'pro'
                }
            } else if (role === 'con') {
                if (!openingConDone) {
                    openingConDone = true
                    badges[i] = { type: 'con_opening', text: '反方申論', icon: 'campaign', colorClass: 'bg-amber-500/20 text-amber-300 border-amber-500/30' }
                } else {
                    currentPhase = 'cross_exam'
                }
            }
            if (openingProDone && openingConDone && currentPhase === 'opening') {
                currentPhase = 'cross_exam'
                crossQuestioner = 'pro'
            }
            continue
        }

        if (currentPhase === 'cross_exam') {
            if (crossQuestioner === 'pro') {
                if (role === 'pro') {
                    proQCount++
                    badges[i] = { type: 'pro_q', text: `正方質詢 Q${proQCount}`, icon: 'gavel', colorClass: 'bg-blue-500/20 text-blue-300 border-blue-500/30' }
                } else if (role === 'con') {
                    if (proQCount === 0) {
                        crossQuestioner = 'con'
                        conQCount++
                        badges[i] = { type: 'con_q', text: `反方質詢 Q${conQCount}`, icon: 'gavel', colorClass: 'bg-amber-500/20 text-amber-300 border-amber-500/30' }
                    } else {
                        conACount++
                        badges[i] = { type: 'con_a', text: `反方答辯 A${conACount}`, icon: 'forum', colorClass: 'bg-amber-500/20 text-amber-300 border-amber-500/30' }
                        if (conACount >= 10) {
                            crossQuestioner = 'con'
                        }
                    }
                }
            } else { // crossQuestioner === 'con'
                if (role === 'con') {
                    conQCount++
                    badges[i] = { type: 'con_q', text: `反方質詢 Q${conQCount}`, icon: 'gavel', colorClass: 'bg-amber-500/20 text-amber-300 border-amber-500/30' }
                } else if (role === 'pro') {
                    if (conQCount === 0) {
                        currentPhase = 'closing'
                        badges[i] = { type: 'pro_closing', text: '正方結論', icon: 'summarize', colorClass: 'bg-purple-500/20 text-purple-300 border-purple-500/30' }
                    } else {
                        proACount++
                        badges[i] = { type: 'pro_a', text: `正方答辯 A${proACount}`, icon: 'forum', colorClass: 'bg-blue-500/20 text-blue-300 border-blue-500/30' }
                        if (proACount >= 10) {
                            currentPhase = 'closing'
                        }
                    }
                }
            }
            continue
        }

        if (currentPhase === 'closing') {
            if (role === 'pro') {
                badges[i] = { type: 'pro_closing', text: '正方結論', icon: 'summarize', colorClass: 'bg-purple-500/20 text-purple-300 border-purple-500/30' }
            } else if (role === 'con') {
                badges[i] = { type: 'con_closing', text: '反方結論', icon: 'summarize', colorClass: 'bg-purple-500/20 text-purple-300 border-purple-500/30' }
            }
            continue
        }
    }

    return {
        badges,
        currentPhase,
        crossQuestioner,
        proQCount,
        conACount,
        conQCount,
        proACount
    }
}

function renderAllMessages() {
    const container = document.getElementById('chat-messages')
    if (!container) return

    container.innerHTML = ''
    const res = computeMessageBadges(debateMessages)
    const badgesMap = res.badges

    debateMessages.forEach((msg, idx) => {
        const wrapper = document.createElement('div')
        const isPro = msg.role === 'pro'
        const isCon = msg.role === 'con'
        const isSystem = msg.role === 'system'

        if (isSystem) {
            wrapper.className = 'flex justify-center'
            wrapper.innerHTML = `
                <div class="message-bubble-system px-4 py-2 max-w-md text-center">
                    ${escapeHtml(msg.content)}
                </div>
            `
        } else {
            const isMe = currentUser && (
                currentUser.user_id === msg.sender_id ||
                currentUser.username === msg.sender_id
            )
            const align = isPro ? 'justify-end' : 'justify-start'
            const bubbleClass = isPro ? 'message-bubble-pro' : 'message-bubble-con'
            const senderName = isPro
                ? (document.getElementById('pro-name')?.textContent || '正方')
                : (document.getElementById('con-name')?.textContent || '反方')

            const badge = badgesMap[idx]
            let qaBadgeHtml = ''
            if (badge) {
                qaBadgeHtml = `<div class="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-bold mb-1.5 ${badge.colorClass}"><span class="material-symbols-outlined text-[13px]">${badge.icon}</span><span>${badge.text}</span></div>`
            }

            wrapper.className = `flex ${align}`
            wrapper.innerHTML = `
                <div class="${bubbleClass} px-4 py-2.5 max-w-[75%] text-sm leading-relaxed flex flex-col">
                    ${qaBadgeHtml}
                    ${isMe ? '' : `<span class="text-xs opacity-70 font-bold block mb-1">${senderName}</span>`}
                    <span>${escapeHtml(msg.content)}</span>
                </div>
            `
        }
        container.appendChild(wrapper)
    })

    container.scrollTop = container.scrollHeight
}

function appendMessage(msg) {
    const container = document.getElementById('chat-messages')
    if (!container) return

    const exists = msg.id && debateMessages.some(m => m.id === msg.id)
    if (!exists) {
        debateMessages.push(msg)
    }
    lastMsgTimestamp = Date.now()
    renderAllMessages()
    updateQuestionCounter()
}

function escapeHtml(str) {
    const div = document.createElement('div')
    div.textContent = str
    return div.innerHTML
}

function subscribeToMessages(roomId) {
    unsubscribeMessages()

    messageSubscription = debateClient
        .channel('debate-messages-' + roomId)
        .on(
            'postgres_changes',
            {
                event: 'INSERT',
                schema: 'public',
                table: 'debate_messages',
                filter: `room_id=eq.${roomId}`
            },
            (payload) => {
                const msg = payload.new || payload.record
                if (msg && msg.content) {
                    appendMessage(msg)
                }
            }
        )
        .subscribe((status) => {
            console.log('Message subscription status:', status)
            if (status === 'SUBSCRIBED') {
                isRealtimeHealthy = true
            } else if (status === 'CLOSED' || status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
                isRealtimeHealthy = false
                startFallbackPolling(roomId)
            }
        })
}

function subscribeToRoom(roomId) {
    roomSubscription = debateClient
        .channel('debate-room-' + roomId)
        .on(
            'postgres_changes',
            {
                event: 'UPDATE',
                schema: 'public',
                table: 'debate_rooms',
                filter: `id=eq.${roomId}`
            },
            (payload) => {
                const room = payload.new || payload.record
                if (room) {
                    const prevTurn = currentRoom.current_turn
                    const prevStatus = currentRoom.status
                    const prevPhase = currentRoom.phase
                    const prevWinner = currentRoom.winner
                    currentRoom = room

                    if (room.status !== prevStatus) {
                        if (room.status === 'completed') {
                            appendMessage({
                                role: 'system',
                                content: `辯論結束！勝方：${room.winner || '等待裁判判定'}`
                            })
                            updateRoomStatusBadge(room.status)
                            stopTimer()
                            disableMessageInput()
                            loadJudgment(room.id)
                            if (!room.winner) {
                                pollJudgeProgress(room.id);
                            }
                        } else if (room.status === 'active' && prevStatus === 'waiting') {
                            // Opponent just joined — show message input and start debate
                            updateRoomStatusBadge(room.status)
                            const inputArea = document.getElementById('message-input-area')
                            if (inputArea) inputArea.classList.remove('hidden')
                            const chatContainer = document.getElementById('chat-messages')
                            if (chatContainer) {
                                chatContainer.innerHTML = '<div class="text-center text-[var(--Text-Muted)] text-sm py-4"><span class="material-symbols-outlined align-middle text-sm">forum</span> 辯論即將開始，等待雙方就位...</div>'
                            }
                            updatePhaseIndicator(room.phase, room.status)
                            showPhaseTransition('opening')
                            startTimer()
                            loadPlayers()
                            loadExistingMessages()
                        }
                    }

                    // Detect winner change from background judge
                    if (room.status === 'completed' && room.winner && room.winner !== prevWinner) {
                        loadJudgment(room.id)
                    }


                    if (room.status === 'active') {
                        updateTurnIndicator()
                        updateQuestionCounter()
                        if (room.phase !== prevPhase) {
                            updatePhaseIndicator(room.phase, room.status)
                            // Show phase-transition overlay only for real phase changes
                            // (skip the initial subscription update where prevPhase is null)
                            if (prevPhase) {
                                showPhaseTransition(room.phase)
                            }
                        }
                        if (!timerInterval || room.turn_end_at !== (payload.old || {}).turn_end_at) {
                            startTimer()
                        }
                    }
                }
            }
        )
        .subscribe((status) => {
            console.log('Room subscription status:', status)
            if (status === 'SUBSCRIBED') {
                isRealtimeHealthy = true
            } else if (status === 'CLOSED' || status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
                isRealtimeHealthy = false
                startFallbackPolling(roomId)
            }
        })
}

function startFallbackPolling(roomId) {
    if (fallbackPollingInterval) return
    console.warn('[Debate Realtime] Starting backup HTTP polling (5s interval)')
    fallbackPollingInterval = setInterval(async () => {
        if (!currentRoom || !roomId) return
        try {
            const res = await fetch('/api/debate/get_room', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ room_id: roomId })
            })
            const data = await res.json()
            if (data && data.room) {
                const room = data.room
                currentRoom = room
                if (room.status === 'active') {
                    updateTurnIndicator()
                    updateQuestionCounter()
                    updatePhaseIndicator(room.phase, room.status)
                }
            }
            loadExistingMessages()
        } catch (e) {
            console.error('[Debate Fallback Polling Error]', e)
        }
    }, 5000)
}

function stopFallbackPolling() {
    if (fallbackPollingInterval) {
        clearInterval(fallbackPollingInterval)
        fallbackPollingInterval = null
    }
}

function updateRoomStatusBadge(status) {
    const badge = document.getElementById('room-status-badge')
    if (!badge) return
    if (status === 'completed') {
        badge.innerHTML = `
            <span class="material-symbols-outlined text-sm text-green-500">check_circle</span>
            <span class="text-green-500">已結束</span>
        `
    } else if (status === 'active') {
        badge.innerHTML = `
            <span class="material-symbols-outlined text-sm">radio_button_checked</span>
            <span>進行中</span>
        `
    } else if (status === 'waiting') {
        badge.innerHTML = `
            <span class="material-symbols-outlined text-sm text-yellow-500">hourglass_empty</span>
            <span class="text-yellow-500">等待對手</span>
        `
    }
}

function unsubscribeMessages() {
    if (messageSubscription) {
        debateClient.removeChannel(messageSubscription)
        messageSubscription = null
    }
}

function unsubscribeRoom() {
    if (roomSubscription) {
        debateClient.removeChannel(roomSubscription)
        roomSubscription = null
    }
}

function updateTurnIndicator() {
    const proIndicator = document.getElementById('pro-turn-indicator')
    const conIndicator = document.getElementById('con-turn-indicator')
    const proCard = document.getElementById('pro-player-card')
    const conCard = document.getElementById('con-player-card')
    const proRole = document.getElementById('pro-stance-label')
    const conRole = document.getElementById('con-stance-label')

    if (!currentRoom || currentRoom.status !== 'active') {
        if (proIndicator) proIndicator.classList.add('hidden')
        if (conIndicator) conIndicator.classList.add('hidden')
        if (proCard) proCard.classList.remove('turn-active', 'turn-inactive')
        if (conCard) conCard.classList.remove('turn-active', 'turn-inactive')
        return
    }

    if (myRole && currentRoom.current_turn === myRole) {
        if (lastPlayedTurnRole !== myRole) {
            lastPlayedTurnRole = myRole
            playChimeSound()
        }
    } else {
        lastPlayedTurnRole = currentRoom.current_turn
    }

    if (currentRoom.current_turn === 'pro') {
        proIndicator.classList.remove('hidden')
        conIndicator.classList.add('hidden')
        proCard.classList.add('turn-active')
        proCard.classList.remove('turn-inactive')
        conCard.classList.add('turn-inactive')
        conCard.classList.remove('turn-active')
    } else {
        proIndicator.classList.add('hidden')
        conIndicator.classList.remove('hidden')
        conCard.classList.add('turn-active')
        conCard.classList.remove('turn-inactive')
        proCard.classList.add('turn-inactive')
        proCard.classList.remove('turn-active')
    }

    // 質詢階段顯示誰是質詢人 / 答辯人
    if (proRole && conRole) {
        if (currentRoom.phase === 'cross_exam') {
            const info = getQuestionerInfo()
            const questioning = info.questioner  // '正方' or '反方'
            const answering = info.respondent

            const Q_CLS = 'font-bold text-[var(--Primary)]'
            const A_CLS = 'text-[var(--Text-Muted)]'
            if (currentRoom.current_turn === 'pro') {
                if (questioning === '正方') {
                    proRole.className = `text-sm ${Q_CLS}`
                    proRole.textContent = '質詢中'
                    conRole.className = `text-sm ${A_CLS}`
                    conRole.textContent = '答辯中'
                } else {
                    proRole.className = `text-sm ${A_CLS}`
                    proRole.textContent = '答辯中'
                    conRole.className = `text-sm ${Q_CLS}`
                    conRole.textContent = '質詢中'
                }
            } else {
                if (questioning === '反方') {
                    conRole.className = `text-sm ${Q_CLS}`
                    conRole.textContent = '質詢中'
                    proRole.className = `text-sm ${A_CLS}`
                    proRole.textContent = '答辯中'
                } else {
                    conRole.className = `text-sm ${A_CLS}`
                    conRole.textContent = '答辯中'
                    proRole.className = `text-sm ${Q_CLS}`
                    proRole.textContent = '質詢中'
                }
            }
        } else {
            // 非質詢階段還原立場文字
            if (window.debatePollOptions) {
                proRole.textContent = `主張「${window.debatePollOptions.pro}」立場`
                conRole.textContent = `主張「${window.debatePollOptions.con}」立場`
            } else {
                proRole.textContent = '正方立場'
                conRole.textContent = '反方立場'
            }
        }
    }

    updateMessageInputState()
}

function updateMessageInputState() {
    const input = document.getElementById('message-input')
    const sendBtn = document.getElementById('send-message-btn')
    const endTurnBtn = document.getElementById('end-turn-btn')
    const surrenderBtn = document.getElementById('surrender-btn')
    if (!input || !sendBtn) return

    if (surrenderBtn) {
        if (myRole && currentRoom && currentRoom.status === 'active') {
            surrenderBtn.classList.remove('hidden')
        } else {
            surrenderBtn.classList.add('hidden')
        }
    }

    if (currentRoom.status !== 'active') {
        input.disabled = true
        input.placeholder = '辯論已結束'
        sendBtn.style.opacity = '0.4'
        sendBtn.style.pointerEvents = 'none'
        if (endTurnBtn) endTurnBtn.classList.add('hidden')
        return
    }

    const PHASE_PLACEHOLDERS = {
        'opening': '提出你的開場論點...',
        'cross_exam': '質詢對手或回應提問...',
        'closing': '發表你的總結...'
    }

    if (myRole && currentRoom.current_turn !== myRole) {
        input.disabled = true
        const phase = currentRoom.phase || 'opening'
        input.placeholder = '等待對手發言中...'
        sendBtn.style.opacity = '0.4'
        sendBtn.style.pointerEvents = 'none'
        if (endTurnBtn) endTurnBtn.classList.add('hidden')
    } else if (myRole) {
        input.disabled = false
        const phase = currentRoom.phase || 'opening'
        input.placeholder = PHASE_PLACEHOLDERS[phase] || '輸入你的辯論發言...'
        sendBtn.style.opacity = '1'
        sendBtn.style.pointerEvents = 'auto'
        loadDraft()
        // 結束回合按鈕：只在質詢階段且使用者為「質詢方」發問回合時顯示
        if (endTurnBtn) {
            const res = computeMessageBadges(debateMessages)
            const questioner = res.crossQuestioner || currentRoom.questioner || 'pro'
            if (currentRoom.phase === 'cross_exam' && myRole === questioner) {
                endTurnBtn.classList.remove('hidden')
                endTurnBtn.title = '提前結束你的質詢階段'
            } else {
                endTurnBtn.classList.add('hidden')
            }
        }
    } else {
        input.disabled = true
        input.placeholder = '旁觀者無法發言'
        sendBtn.style.opacity = '0.4'
        sendBtn.style.pointerEvents = 'none'
        if (endTurnBtn) endTurnBtn.classList.add('hidden')
    }
    updateCharCounter()
}

function disableMessageInput() {
    const input = document.getElementById('message-input')
    const sendBtn = document.getElementById('send-message-btn')
    const endTurnBtn = document.getElementById('end-turn-btn')
    const surrenderBtn = document.getElementById('surrender-btn')
    if (input) input.disabled = true
    if (sendBtn) {
        sendBtn.style.opacity = '0.4'
        sendBtn.style.pointerEvents = 'none'
    }
    if (endTurnBtn) endTurnBtn.classList.add('hidden')
    if (surrenderBtn) surrenderBtn.classList.add('hidden')
    clearDraft()
}

async function surrenderDebate() {
    if (!currentRoom || !myRole || currentRoom.status !== 'active') return
    if (!confirm('您確定要退賽／認輸嗎？這將會判定對方獲勝並結束辯論。')) return

    try {
        const res = await fetch('/api/debate/surrender', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ room_id: currentRoom.id })
        })
        const data = await res.json()
        if (!data.success) {
            showMessageError(data.error || '退賽失敗')
        }
    } catch (e) {
        console.error('Surrender error:', e)
        showMessageError('退賽連線錯誤')
    }
}

async function endTurn() {
    if (!currentRoom || !myRole) return
    if (currentRoom.current_turn !== myRole) return

    try {
        const res = await fetch('/api/debate/end_turn', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ room_id: currentRoom.id })
        })
        const result = await res.json()
        if (!result.success) {
            console.warn('End turn failed:', result.error)
            showMessageError(result.error || '結束回合失敗')
        }
    } catch (e) {
        console.error('End turn error:', e)
    }
}

let isSendingMessage = false

async function sendDebateMessage() {
    if (isSendingMessage) return
    const input = document.getElementById('message-input')
    if (!input) return
    const content = input.value.trim()
    if (!content || !currentRoom || !myRole) return

    if (currentRoom.current_turn !== myRole) {
        showMessageError('不是你的回合')
        return
    }

    const minLen = getMinCharLength()
    if (content.length < minLen) {
        const phaseName = (!currentRoom || currentRoom.phase === 'cross_exam') ? '質詢' : '申論／結論'
        showMessageError(`發言字數不足（${phaseName}至少需要 ${minLen} 個字）`)
        return
    }

    isSendingMessage = true
    try {
        const res = await fetch('/api/debate/send_message', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                room_id: currentRoom.id,
                content: content
            })
        })
        const result = await res.json()
        if (!result.success) {
            showMessageError(result.error || '送出發言失敗')
        } else {
            input.value = ''
            input.style.height = 'auto'
            clearDraft()
            hideMessageError()
            updateCharCounter()
        }
    } catch (e) {
        console.error('Send message failed:', e)
        showMessageError('發送訊息發生網路錯誤')
    } finally {
        isSendingMessage = false
    }
}

function startTimer() {
    stopTimer()
    // Reset timeout guard on new timer
    window._timeoutReported = false

    if (!currentRoom || !currentRoom.turn_end_at || currentRoom.status !== 'active') {
        document.getElementById('timer-countdown').textContent = '--:--'
        document.getElementById('timer-bar-fill').style.width = '100%'
        return
    }

    function tick() {
        const now = new Date()
        const end = new Date(currentRoom.turn_end_at)
        const diff = end - now

        if (diff <= 0) {
            document.getElementById('timer-countdown').textContent = '00:00'
            document.getElementById('timer-bar-fill').style.width = '0%'
            stopTimer()
            // Report timeout to server once
            if (!window._timeoutReported) {
                window._timeoutReported = true
                reportTimeout()
            }
            return
        }

        const mins = Math.floor(diff / 60000)
        const secs = Math.floor((diff % 60000) / 1000)
        document.getElementById('timer-countdown').textContent =
            `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`

        const totalDuration = 210 * 1000  // 3 分半
        const pct = Math.max(0, (diff / totalDuration) * 100)
        document.getElementById('timer-bar-fill').style.width = pct + '%'

        if (diff <= 10000) {
            document.getElementById('timer-bar-fill').style.backgroundColor = '#ef4444'
            if (myRole && currentRoom.current_turn === myRole && Math.floor(diff / 1000) % 2 === 0) {
                playWarningTickSound()
            }
        } else {
            document.getElementById('timer-bar-fill').style.backgroundColor = 'var(--Primary)'
        }
    }

    tick()
    timerInterval = setInterval(tick, 500)
}

function stopTimer() {
    if (timerInterval) {
        clearInterval(timerInterval)
        timerInterval = null
    }
}

async function reportTimeout() {
    if (!currentRoom || !myRole) return
    try {
        const res = await fetch('/api/debate/timeout_turn', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ room_id: currentRoom.id })
        })
        const data = await res.json()
        if (!data.success) {
            console.warn('Timeout report failed:', data.error)
        }
    } catch (e) {
        console.error('Timeout report error:', e)
    }
}

function subscribeSpectatorChannel(roomId) {
    unsubscribeSpectatorChannel()

    spectatorChannel = debateClient
        .channel('debate-spectator-' + roomId)
        .on('broadcast', { event: 'spectator_join' }, () => {
            spectatorCount++
            updateSpectatorCountUI()
        })
        .on('broadcast', { event: 'spectator_leave' }, () => {
            spectatorCount = Math.max(0, spectatorCount - 1)
            updateSpectatorCountUI()
        })
        .on('broadcast', { event: 'spectator_vote' }, (payload) => {
            const vote = payload.payload
            if (vote && vote.proVotes !== undefined) {
                proVotes = vote.proVotes || 0
                conVotes = vote.conVotes || 0
            } else if (vote && vote.side === 'pro') proVotes++
            else if (vote && vote.side === 'con') conVotes++
            updateSentimentBarUI()
            updateSpectatorCountUI()
        })
        .on('broadcast', { event: 'spectator_tally' }, (payload) => {
            const tally = payload.payload
            if (tally) {
                proVotes = tally.proVotes || 0
                conVotes = tally.conVotes || 0
                spectatorCount = tally.spectatorCount || 0
                updateSentimentBarUI()
                updateSpectatorCountUI()
            }
        })
        .subscribe((status) => {
            console.log('Spectator channel status:', status)
            if (status === 'SUBSCRIBED') {
                spectatorChannel.send({ type: 'broadcast', event: 'spectator_join', payload: {} })
                if (hasVoted && myVote) {
                    spectatorChannel.send({ type: 'broadcast', event: 'spectator_vote', payload: { side: myVote } })
                }
                if (hasVoted) broadcasterTally()
            }
        })
}

function unsubscribeSpectatorChannel() {
    if (spectatorChannel) {
        debateClient.removeChannel(spectatorChannel)
        spectatorChannel = null
    }
}

function updateSpectatorCountUI() {
    const el = document.getElementById('spectator-count')
    if (el) {
        el.textContent = (spectatorCount + (myRole ? 2 : 0)) + ' 人在觀看（含辯論者）'
    }
}

function updateRoleBadge() {
    const badge = document.getElementById('my-role-badge')
    if (!badge) return

    if (myRole === 'pro') {
        badge.classList.remove('hidden', 'bg-[var(--Card-Border)]', 'text-[var(--Text-Muted)]')
        badge.classList.add('bg-[var(--Primary)]', 'text-white')
        badge.textContent = '正方辯手'
    } else if (myRole === 'con') {
        badge.classList.remove('hidden', 'bg-[var(--Card-Border)]', 'text-[var(--Text-Muted)]')
        badge.classList.add('bg-[var(--Secondary)]', 'text-white')
        badge.textContent = '反方辯手'
    } else if (currentUser && currentUser.logged_in) {
        badge.classList.remove('hidden')
        badge.classList.add('bg-[var(--Card-Border)]', 'text-[var(--Text-Muted)]')
        badge.textContent = '旁觀者'
    } else {
        badge.classList.remove('hidden')
        badge.classList.add('bg-[var(--Card-Border)]', 'text-[var(--Text-Muted)]')
        badge.textContent = '訪客（旁觀）'
    }
}

function updatePhaseIndicator(phase, roomStatus) {
    const phases = ['opening', 'cross_exam', 'closing']
    const activeIdx = phases.indexOf(phase)
    const isComplete = roomStatus === 'completed'

    phases.forEach((p, idx) => {
        const step = document.querySelector(`.phase-step[data-phase="${p}"]`)
        if (!step) return
        step.classList.remove('active', 'completed')
        if (idx < activeIdx || isComplete) {
            step.classList.add('completed')
        } else if (idx === activeIdx) {
            step.classList.add('active')
        }
    })

    // Style arrows between steps
    document.querySelectorAll('.phase-arrow').forEach((arrow, idx) => {
        arrow.classList.remove('completed')
        if (isComplete || (idx < activeIdx && activeIdx > 0)) {
            arrow.classList.add('completed')
        }
    })
}

// ── Cross-Exam Question Counter ───────────────────────
function getCrossExamCounts() {
    const res = computeMessageBadges(debateMessages)
    return {
        proTotal: res.proQCount,
        conTotal: res.conQCount
    }
}

function getQuestionerInfo() {
    const res = computeMessageBadges(debateMessages)
    if (res.crossQuestioner === 'pro') {
        return {
            questioner: '正方',
            respondent: '反方',
            used: res.proQCount,
            max: MAX_CROSS_QUESTIONS,
            remaining: Math.max(0, MAX_CROSS_QUESTIONS - res.proQCount)
        }
    } else {
        return {
            questioner: '反方',
            respondent: '正方',
            used: res.conQCount,
            max: MAX_CROSS_QUESTIONS,
            remaining: Math.max(0, MAX_CROSS_QUESTIONS - res.conQCount)
        }
    }
}

function updateQuestionCounter() {
    const counter = document.getElementById('cross-exam-counter')
    const countText = document.getElementById('cross-exam-count-text')
    const barFill = document.getElementById('cross-exam-bar-fill')
    if (!counter || !countText || !barFill) return

    if (!currentRoom || currentRoom.phase !== 'cross_exam') {
        counter.classList.add('hidden')
        return
    }

    const { proTotal, conTotal } = getCrossExamCounts()
    counter.classList.remove('hidden')

    const info = getQuestionerInfo()

    countText.innerHTML = `${info.questioner}質詢 · ${info.respondent}答辯 · 已問 ${info.used}/${info.max}`
    barFill.style.width = `${Math.min(100, (info.used / info.max) * 100)}%`
}

// ── Phase Transition Overlay ──────────────────────────
function getCrossExamTransitionMeta() {
    const info = getQuestionerInfo()
    return {
        title: '質詢階段',
        subtitle: `${info.questioner}提問 · ${info.respondent}答辯（各 ${MAX_CROSS_QUESTIONS} 輪）`,
        icon: 'question_exchange',
        dotIdx: 1
    }
}

const PHASE_TRANSITION_META = {
    opening: {
        title: '申論階段',
        subtitle: '請雙方提出開場論點',
        icon: 'campaign',
        dotIdx: 0
    },
    cross_exam: null,  // dynamically resolved
    closing: {
        title: '結論階段',
        subtitle: '請雙方發表總結陳述',
        icon: 'summarize',
        dotIdx: 2
    }
}

let phaseTransitionTimer = null

function showPhaseTransition(newPhase) {
    const overlay = document.getElementById('phase-transition-overlay')
    if (!overlay) return

    if (phaseTransitionTimer) {
        clearTimeout(phaseTransitionTimer)
        phaseTransitionTimer = null
    }

    // cross_exam 的 meta 需動態填入提問方/答辯方
    let meta = PHASE_TRANSITION_META[newPhase]
    if (newPhase === 'cross_exam') {
        meta = getCrossExamTransitionMeta()
    }
    if (!meta) return

    // Populate content
    const iconEl = document.getElementById('phase-transition-icon')
    const titleEl = document.getElementById('phase-transition-title')
    const subtitleEl = document.getElementById('phase-transition-subtitle')
    if (iconEl) iconEl.innerHTML = `<span class="material-symbols-outlined" style="font-size:48px;">${meta.icon}</span>`
    if (titleEl) titleEl.textContent = meta.title
    if (subtitleEl) subtitleEl.textContent = meta.subtitle

    // Highlight the correct phase dot
    const dots = overlay.querySelectorAll('.phase-dot')
    dots.forEach((dot, idx) => {
        dot.classList.remove('bg-[var(--Primary)]', 'scale-125')
        dot.classList.add('bg-[var(--Card-Border)]')
        if (idx === meta.dotIdx) {
            dot.classList.remove('bg-[var(--Card-Border)]')
            dot.classList.add('bg-[var(--Primary)]', 'scale-125')
        }
    })

    // Reset overlay state, trigger reflow to restart transitions
    overlay.classList.remove('dimmed', 'fading', 'undimming')
    void overlay.offsetWidth  // force reflow so re-adding class restarts animation

    // Phase 1: dim background + modal fades in
    overlay.classList.add('dimmed')

    // Phase 2: start fading out modal after showing
    phaseTransitionTimer = setTimeout(() => {
        overlay.classList.add('fading')
        phaseTransitionTimer = setTimeout(() => {
            // Phase 3: undim background (fade back to normal brightness)
            overlay.classList.remove('dimmed')
            overlay.classList.add('undimming')
            phaseTransitionTimer = setTimeout(() => {
                // Reset everything
                overlay.classList.remove('fading', 'undimming')
                phaseTransitionTimer = null
            }, 400)  // matches CSS transition duration
        }, 300)  // matches card fade-out duration
    }, 1800)  // modal display duration
}

function updateSentimentBarUI() {
    const total = proVotes + conVotes
    const proPct = total > 0 ? Math.round((proVotes / total) * 100) : 50
    const conPct = total > 0 ? Math.round((conVotes / total) * 100) : 50

    const proLabel = document.getElementById('pro-sentiment-label')
    const conLabel = document.getElementById('con-sentiment-label')
    const proBar = document.getElementById('sentiment-pro-bar')
    const conBar = document.getElementById('sentiment-con-bar')

    if (proLabel) proLabel.textContent = `正方 ${proPct}%`
    if (conLabel) conLabel.textContent = `反方 ${conPct}%`
    if (proBar) proBar.style.width = proPct + '%'
    if (conBar) conBar.style.width = conPct + '%'
}

function broadcasterTally() {
    if (spectatorChannel) {
        spectatorChannel.send({
            type: 'broadcast',
            event: 'spectator_tally',
            payload: { proVotes, conVotes, spectatorCount }
        })
    }
}

function castSpectatorVote(side) {
    if (myRole) return
    if (hasVoted) return

    hasVoted = true
    myVote = side

    if (side === 'pro') proVotes++
    else conVotes++

    updateSentimentBarUI()

    const proBtn = document.getElementById('vote-pro-btn')
    const conBtn = document.getElementById('vote-con-btn')
    const feedback = document.getElementById('vote-feedback')

    if (proBtn) {
        proBtn.disabled = true
        proBtn.style.opacity = '0.5'
        proBtn.style.cursor = 'default'
        if (side === 'pro') {
            proBtn.classList.add('bg-[var(--Primary)]', 'text-white')
            proBtn.classList.remove('btn-secondary')
            proBtn.innerHTML = '<span class="material-symbols-outlined text-sm">check_circle</span> 已支持正方'
        } else {
            proBtn.classList.add('bg-[var(--Card-Border)]', 'text-[var(--Text-Muted)]')
            proBtn.classList.remove('btn-secondary')
        }
    }
    if (conBtn) {
        conBtn.disabled = true
        conBtn.style.opacity = '0.5'
        conBtn.style.cursor = 'default'
        if (side === 'con') {
            conBtn.classList.add('bg-[var(--Secondary)]', 'text-white')
            conBtn.classList.remove('btn-secondary')
            conBtn.innerHTML = '<span class="material-symbols-outlined text-sm">check_circle</span> 已支持反方'
        } else {
            conBtn.classList.add('bg-[var(--Card-Border)]', 'text-[var(--Text-Muted)]')
            conBtn.classList.remove('btn-secondary')
        }
    }
    if (feedback) feedback.classList.remove('hidden')

    if (spectatorChannel) {
        spectatorChannel.send({
            type: 'broadcast',
            event: 'spectator_vote',
            payload: { side }
        })
    }
}

async function loadJudgment(roomId) {
    try {
        const res = await fetch('/api/debate/judgment/' + roomId)
        const data = await res.json()
        if (data.judgment) {
            stopJudgeProgressPolling();
            displayJudgment(data.judgment, data.winner)
        } else if (currentRoom && currentRoom.winner) {
            document.getElementById('judge-card').classList.remove('hidden')
            const btn = document.getElementById('trigger-judge-btn')
            if (btn) btn.classList.remove('hidden')
        }
    } catch (e) {
        console.error('Failed to load judgment:', e)
    }
}

let currentJudgmentData = null

function openJudgeModalFromCard() {
    if (currentJudgmentData) {
        showJudgeModal(currentJudgmentData, currentJudgmentData.winner)
    }
}

function displayJudgment(judgment, winner) {
    currentJudgmentData = judgment
    const card = document.getElementById('judge-card')
    if (!card) return
    card.classList.remove('hidden')
    card.classList.add('!border-[var(--Primary)]')

    // Normalize field names (DB ⊶ ai_scores/ai_reasoning, triggerJudge ⊶ scores/reasoning)
    const scores = judgment.scores || judgment.ai_scores
    const reasoning = judgment.reasoning || judgment.ai_reasoning

    const aiSection = document.getElementById('judge-ai-section')
    const specSection = document.getElementById('judge-spectator-section')

    if (judgment.winner || winner) {
        aiSection.classList.remove('hidden')
        const w = judgment.winner || winner
        const badge = document.getElementById('judge-ai-winner-badge')
        badge.classList.remove('hidden')
        if (w === 'pro') {
            badge.textContent = '正方勝'
            badge.className = 'px-2 py-0.5 rounded-full text-xs font-bold bg-[var(--Primary)] text-white'
        } else if (w === 'con') {
            badge.textContent = '反方勝'
            badge.className = 'px-2 py-0.5 rounded-full text-xs font-bold bg-[var(--Secondary)] text-white'
        } else {
            badge.textContent = '平手'
            badge.className = 'px-2 py-0.5 rounded-full text-xs font-bold bg-[var(--Card-Border)] text-[var(--Text-Muted)]'
        }

        if (scores) {
            const sidebarRadarContainer = document.getElementById('sidebar-radar-container')
            if (sidebarRadarContainer) {
                sidebarRadarContainer.classList.remove('hidden')
                renderRadarChart('judge-sidebar-radar-chart', scores)
            }
        }

        const reasoningEl = document.getElementById('judge-reasoning')
        if (reasoning) {
            reasoningEl.textContent = reasoning
        }
    }

    if (judgment.spectator_winner) {
        specSection.classList.remove('hidden')
        const badge = document.getElementById('judge-spectator-winner-badge')
        const sw = judgment.spectator_winner
        if (sw === 'pro') {
            badge.textContent = '正方勝'
            badge.className = 'px-2 py-0.5 rounded-full text-xs font-bold bg-[var(--Primary)] text-white'
        } else if (sw === 'con') {
            badge.textContent = '反方勝'
            badge.className = 'px-2 py-0.5 rounded-full text-xs font-bold bg-[var(--Secondary)] text-white'
        } else {
            badge.textContent = '平手'
            badge.className = 'px-2 py-0.5 rounded-full text-xs font-bold bg-[var(--Card-Border)] text-[var(--Text-Muted)]'
        }

        const votesEl = document.getElementById('judge-spectator-votes')
        if (judgment.spectator_pro_votes !== undefined) {
            votesEl.textContent = `正方 ${judgment.spectator_pro_votes} 票 ／ 反方 ${judgment.spectator_con_votes} 票`
        }
    }

    const btn = document.getElementById('trigger-judge-btn')
    if (btn) btn.classList.add('hidden')

    // Also show the modal popup
    showJudgeModal(judgment, winner)
}

async function triggerJudge() {
    const btn = document.getElementById('trigger-judge-btn')
    const loading = document.getElementById('judge-loading')
    if (btn) btn.classList.add('hidden')
    if (loading) loading.classList.remove('hidden')

    try {
        const res = await fetch('/api/debate/judge', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                room_id: currentRoom.id,
                pro_votes: proVotes,
                con_votes: conVotes
            })
        })
        const data = await res.json()
        if (loading) loading.classList.add('hidden')

        if (data.success) {
            const result = data.result
            displayJudgment({
                winner: result.winner,
                scores: result.scores,
                reasoning: result.reasoning,
                spectator_winner: result.spectator_winner,
                spectator_pro_votes: result.spectator_pro_votes,
                spectator_con_votes: result.spectator_con_votes
            }, result.winner)
        } else {
            if (btn) btn.classList.remove('hidden')
            console.error('Judge failed:', data.error)
        }
    } catch (e) {
        console.error('Judge error:', e)
        if (btn) btn.classList.remove('hidden')
        if (loading) loading.classList.add('hidden')
    }
}

function initDebateRoomGlobal() {
    window.addEventListener('beforeunload', () => {
        if (spectatorChannel) {
            spectatorChannel.send({ type: 'broadcast', event: 'spectator_leave', payload: {} })
        }
        unsubscribeMessages()
        unsubscribeRoom()
        unsubscribeSpectatorChannel()
        stopTimer()
    })
}

initDebateRoomGlobal()

// ── Judge Result Modal ─────────────────────────────────

function showJudgeModal(judgment, winner) {
    const modal = document.getElementById('judge-modal')
    if (!modal) return

    // Normalize field names (DB ⊶ ai_scores/ai_reasoning, triggerJudge ⊶ scores/reasoning)
    const scores = judgment.scores || judgment.ai_scores
    const reasoning = judgment.reasoning || judgment.ai_reasoning

    const w = judgment.winner || winner

    // Topic section — reuse title from loaded article if already fetched
    const topicSection = document.getElementById('modal-topic-section')
    const topicLink = document.getElementById('modal-topic-link')
    const debateTopicTitle = document.getElementById('debate-topic-title')
    const debateTopicDisplay = document.getElementById('debate-topic-display')
    if (topicSection && topicLink && debateTopicTitle && !debateTopicDisplay.classList.contains('hidden')) {
        topicSection.classList.remove('hidden')
        topicLink.textContent = debateTopicTitle.textContent
        topicLink.href = `/forum_article/${currentRoom?.topic_id || ''}`
    }

    // Winner badge
    const aiSection = document.getElementById('modal-ai-section')
    const badge = document.getElementById('modal-ai-winner-badge')
    const winnerUsernameEl = document.getElementById('modal-ai-winner-username')
    if (w) {
        aiSection.classList.remove('hidden')
        if (winnerUsernameEl) {
            winnerUsernameEl.classList.remove('hidden')
        }
        if (w === 'pro') {
            badge.innerHTML = '<span class="material-symbols-outlined align-middle mr-1">emoji_events</span><span>正方獲勝！</span>'
            badge.className = 'inline-flex items-center px-6 py-2 rounded-full text-lg font-bold bg-[var(--Primary)] text-white'
            if (winnerUsernameEl) {
                const proName = document.getElementById('pro-name')?.textContent || '正方辯手'
                winnerUsernameEl.textContent = `獲勝者：${proName}`
            }
        } else if (w === 'con') {
            badge.innerHTML = '<span class="material-symbols-outlined align-middle mr-1">emoji_events</span><span>反方獲勝！</span>'
            badge.className = 'inline-flex items-center px-6 py-2 rounded-full text-lg font-bold bg-[var(--Secondary)] text-white'
            if (winnerUsernameEl) {
                const conName = document.getElementById('con-name')?.textContent || '反方辯手'
                winnerUsernameEl.textContent = `獲勝者：${conName}`
            }
        } else {
            badge.innerHTML = '<span class="material-symbols-outlined align-middle mr-1">gavel</span><span>平手</span>'
            badge.className = 'inline-flex items-center px-6 py-2 rounded-full text-lg font-bold bg-[var(--Card-Border)] text-[var(--Text-Muted)]'
            if (winnerUsernameEl) {
                winnerUsernameEl.textContent = ''
                winnerUsernameEl.classList.add('hidden')
            }
        }
    }

    // Radar Chart
    if (scores) {
        const modalRadarContainer = document.getElementById('modal-radar-container')
        if (modalRadarContainer) {
            modalRadarContainer.classList.remove('hidden')
            renderRadarChart('judge-modal-radar-chart', scores)
        }
    }

    // Reasoning
    const reasoningSection = document.getElementById('modal-ai-reasoning-section')
    const reasoningEl = document.getElementById('modal-reasoning')
    if (reasoning) {
        reasoningSection.classList.remove('hidden')
        
        let formattedReasoning = reasoning;
        formattedReasoning = formattedReasoning.replace(/【(評審\s*\d+\s*\([^)]+\))】/g, '<div class="font-bold text-[var(--Primary)] mt-4 mb-1">【$1】</div>');
        formattedReasoning = formattedReasoning.replace(/\n/g, '<br>');
        
        let aiVotesHtml = '';
        if (scores && scores.ai_votes) {
            const v = scores.ai_votes;
            aiVotesHtml = `<div class="font-bold mb-3 border-b border-[var(--Card-Border)] pb-2 text-base text-[var(--Text)]">AI 裁判投票結果：正方 ${v.pro || 0} 票 ／ 反方 ${v.con || 0} 票 ／ 平手 ${v.tie || 0} 票</div>`;
        }
        
        reasoningEl.innerHTML = aiVotesHtml + formattedReasoning;
    }

    // Spectator
    const specSection = document.getElementById('modal-spectator-section')
    const specBadge = document.getElementById('modal-spectator-winner-badge')
    const votesEl = document.getElementById('modal-spectator-votes')
    if (judgment.spectator_winner) {
        specSection.classList.remove('hidden')
        const sw = judgment.spectator_winner
        specBadge.textContent = sw === 'pro' ? '正方勝' : sw === 'con' ? '反方勝' : '平手'
        specBadge.className = sw === 'pro'
            ? 'px-3 py-0.5 rounded-full text-sm font-bold bg-[var(--Primary)] text-white'
            : sw === 'con'
            ? 'px-3 py-0.5 rounded-full text-sm font-bold bg-[var(--Secondary)] text-white'
            : 'px-3 py-0.5 rounded-full text-sm font-bold bg-[var(--Card-Border)] text-[var(--Text-Muted)]'
        if (judgment.spectator_pro_votes !== undefined) {
            votesEl.textContent = `正方 ${judgment.spectator_pro_votes} 票 ／ 反方 ${judgment.spectator_con_votes} 票`
        }
    }

    // Show modal
    modal.classList.remove('hidden')
    document.body.style.overflow = 'hidden'
}

// Share room link
function shareRoomLink() {
    const url = window.location.href
    if (navigator.share) {
        navigator.share({ title: '辯論房間', url: url }).catch(() => {})
    } else if (navigator.clipboard) {
        navigator.clipboard.writeText(url).then(() => {
            const btn = document.querySelector('[onclick="shareRoomLink()"]')
            if (btn) {
                const original = btn.innerHTML
                btn.innerHTML = '<span class="material-symbols-outlined text-base">check</span><span>已複製</span>'
                setTimeout(() => { btn.innerHTML = original }, 2000)
            }
        }).catch(() => {})
    }
}

// Copy 9-letter invite code with feedback
function copyInviteCodeText(code, btn) {
    if (navigator.clipboard) {
        navigator.clipboard.writeText(code).then(() => {
            const original = btn.innerHTML
            btn.innerHTML = '<span class="material-symbols-outlined text-sm">check</span>已複製 9 位邀請碼'
            setTimeout(() => { btn.innerHTML = original }, 2000)
        }).catch(() => {})
    }
}

// Copy invite link with visual feedback
function copyRoomInviteLink(url, btn) {
    if (navigator.clipboard) {
        navigator.clipboard.writeText(url).then(() => {
            const original = btn.innerHTML
            btn.innerHTML = '<span class="material-symbols-outlined text-sm">check</span>已複製'
            setTimeout(() => { btn.innerHTML = original }, 2000)
        }).catch(() => {})
    }
}

// Escape HTML for safe interpolation
function escapeHtml2(str) {
    const div = document.createElement('div')
    div.textContent = str
    return div.innerHTML
}

// Close modal handlers
document.addEventListener('DOMContentLoaded', () => {
    const modal = document.getElementById('judge-modal')
    if (!modal) return

    function closeModal() {
        modal.classList.add('hidden')
        document.body.style.overflow = ''
    }

    const closeBtn = document.getElementById('judge-modal-close')
    if (closeBtn) closeBtn.addEventListener('click', closeModal)

    const closeBtn2 = document.getElementById('judge-modal-close-btn')
    if (closeBtn2) closeBtn2.addEventListener('click', closeModal)

    modal.addEventListener('click', (e) => {
        if (e.target === modal) closeModal()
    })

    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && !modal.classList.contains('hidden')) closeModal()
    })
})