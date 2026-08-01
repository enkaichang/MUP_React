const { createClient } = supabase

const debateClient = createClient(
    'https://cdzyyjqfblkiwlxgdnki.supabase.co',
    'sb_publishable_H3kC394WZBm-0DqQnUiVmQ_hGEIM7-D'
)

let currentRoom = null
let messageSubscription = null
let roomSubscription = null
let spectatorChannel = null
let spectatorCount = 0
let proVotes = 0
let conVotes = 0
let hasVoted = false
let myVote = null

async function initSpectateRoom(roomId) {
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
                    <a href="/debate_spectate" class="btn-primary inline-flex mt-4">返回旁觀列表</a>
                </div>
            `
            return
        }

        currentRoom = data.room
        proVotes = currentRoom.spectator_pro_votes || 0
        conVotes = currentRoom.spectator_con_votes || 0

        const savedVote = localStorage.getItem('voted_spectator_' + currentRoom.id)
        if (savedVote === 'pro' || savedVote === 'con') {
            hasVoted = true
            myVote = savedVote
        } else {
            hasVoted = false
            myVote = null
        }

        document.getElementById('topic-id-display').textContent = currentRoom.topic_id
        loadDebateTopic(currentRoom.topic_id)
        updateSentimentBarUI()
        renderVoteButtonsUI()

        const badge = document.getElementById('room-status-badge')
        if (currentRoom.status === 'completed') {
            badge.innerHTML = '<span class="material-symbols-outlined text-sm text-green-500">check_circle</span><span class="text-green-500">已結束 (點擊查看判決)</span>'
            badge.classList.add('cursor-pointer', 'hover:opacity-80')
            badge.onclick = () => loadJudgment(roomId)
            loadJudgment(roomId)
        } else if (currentRoom.status === 'waiting') {
            badge.innerHTML = '<span class="material-symbols-outlined text-sm text-yellow-500">hourglass_empty</span><span class="text-yellow-500">等待對手</span>'
        }

        loadPlayers()
        loadExistingMessages()
        subscribeToMessages(roomId)
        subscribeToRoom(roomId)
        subscribeSpectatorChannel(roomId)
    } catch (e) {
        console.error('Failed to load room:', e)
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
            title.href = '#'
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

            const plainContent = article.content
                ? article.content.replace(/[#*`>\[\]()]/g, '').substring(0, 200)
                : ''
            snippet.textContent = plainContent

            if (article.imgs && article.imgs.length > 0) {
                img.src = article.imgs[0]
                img.classList.remove('hidden')
            } else {
                img.classList.add('hidden')
            }

            display.classList.remove('hidden')
        }
    } catch (e) {
        console.error('Failed to load debate topic:', e)
    }
}

async function loadPlayers() {
    if (currentRoom.pro_user_id) {
        try {
            const res = await fetch(`/get_user_profile/${currentRoom.pro_user_id}`)
            const data = await res.json()
            const proName = data.exists ? data.username : '正方辯手'
            document.getElementById('pro-name').textContent = proName
            document.getElementById('pro-name-mobile').textContent = proName
        } catch (e) {
            document.getElementById('pro-name').textContent = '正方辯手'
            document.getElementById('pro-name-mobile').textContent = '正方辯手'
        }
    }
    if (currentRoom.con_user_id) {
        try {
            const res = await fetch(`/get_user_profile/${currentRoom.con_user_id}`)
            const data = await res.json()
            const conName = data.exists ? data.username : '反方辯手'
            document.getElementById('con-name').textContent = conName
            document.getElementById('con-name-mobile').textContent = conName
        } catch (e) {
            document.getElementById('con-name').textContent = '反方辯手'
            document.getElementById('con-name-mobile').textContent = '反方辯手'
        }
    }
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
            container.innerHTML = ''
            data.messages.forEach(msg => appendMessage(msg))
        } else {
            container.innerHTML = '<div class="text-center text-[var(--Text-Muted)] text-sm py-4"><span class="material-symbols-outlined align-middle text-sm">forum</span> 辯論尚未開始...</div>'
        }
        container.scrollTop = container.scrollHeight
    } catch (e) {
        console.error('Failed to load messages:', e)
    }
}

function appendMessage(msg) {
    const container = document.getElementById('chat-messages')
    if (!container) return

    const wrapper = document.createElement('div')
    const isSystem = msg.role === 'system'

    if (isSystem) {
        wrapper.className = 'flex justify-center'
        wrapper.innerHTML = `<div class="message-bubble-system px-4 py-2 max-w-md text-center">${escapeHtml(msg.content)}</div>`
    } else {
        const isPro = msg.role === 'pro'
        const align = isPro ? 'justify-end' : 'justify-start'
        const bubbleClass = isPro ? 'message-bubble-pro' : 'message-bubble-con'
        const senderName = isPro
            ? (document.getElementById('pro-name')?.textContent || '正方')
            : (document.getElementById('con-name')?.textContent || '反方')

        wrapper.className = `flex ${align}`
        wrapper.innerHTML = `
            <div class="${bubbleClass} px-4 py-2.5 leading-relaxed">
                <span class="text-xs opacity-70 font-bold block mb-1">${senderName}</span>
                <span>${escapeHtml(msg.content)}</span>
            </div>
        `
    }

    container.appendChild(wrapper)
    container.scrollTop = container.scrollHeight
}

function escapeHtml(str) {
    const div = document.createElement('div')
    div.textContent = str
    return div.innerHTML
}

function subscribeToMessages(roomId) {
    if (messageSubscription) debateClient.removeChannel(messageSubscription)
    messageSubscription = debateClient
        .channel('sp-messages-' + roomId)
        .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'debate_messages', filter: `room_id=eq.${roomId}` },
            (payload) => { const msg = payload.new || payload.record; if (msg && msg.content) appendMessage(msg) })
        .subscribe()
}

function subscribeToRoom(roomId) {
    roomSubscription = debateClient
        .channel('sp-room-' + roomId)
        .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'debate_rooms', filter: `id=eq.${roomId}` },
            (payload) => {
                const room = payload.new || payload.record
                if (room) {
                    const prevStatus = currentRoom.status
                    const prevWinner = currentRoom.winner
                    currentRoom = room

                    if (room.status !== prevStatus && room.status === 'completed') {
                        appendMessage({ role: 'system', content: `辯論結束！勝方：${room.winner || '等待裁判判定'}` })
                        const badge = document.getElementById('room-status-badge')
                        badge.innerHTML = '<span class="material-symbols-outlined text-sm text-green-500">check_circle</span><span class="text-green-500">已結束 (點擊查看判決)</span>'
                        badge.classList.add('cursor-pointer', 'hover:opacity-80')
                        badge.onclick = () => loadJudgment(roomId)
                        // Judge may not have finished yet (background thread); will retry on winner change
                        if (room.winner) {
                            loadJudgment(roomId)
                        }
                    }

                    // Detect winner update from background judge (happens after status becomes 'completed')
                    if (room.status === 'completed' && room.winner && room.winner !== prevWinner) {
                        const badge = document.getElementById('room-status-badge')
                        badge.innerHTML = '<span class="material-symbols-outlined text-sm text-green-500">check_circle</span><span class="text-green-500">已結束 (點擊查看判決)</span>'
                        badge.classList.add('cursor-pointer', 'hover:opacity-80')
                        badge.onclick = () => loadJudgment(roomId)
                        appendMessage({ role: 'system', content: `AI 裁判結果出爐：${room.winner === 'pro' ? '正方獲勝' : room.winner === 'con' ? '反方獲勝' : '平手'}！` })
                        loadJudgment(roomId)
                    }
                }
            })
        .subscribe()
}

async function loadJudgment(roomId) {
    try {
        const res = await fetch('/api/debate/judgment/' + roomId)
        const data = await res.json()
        if (data.judgment) {
            displayJudgment(data.judgment, data.winner)
        }
    } catch (e) {
        console.error('Failed to load judgment:', e)
    }
}

function displayJudgment(judgment, winner) {
    // Also show the modal popup
    showJudgeModal(judgment, winner)
}

// ── Judge Result Modal ─────────────────────────────────

function showJudgeModal(judgment, winner) {
    const modal = document.getElementById('judge-modal')
    if (!modal) return

    const scores = judgment.scores || judgment.ai_scores
    const reasoning = judgment.reasoning || judgment.ai_reasoning

    const w = judgment.winner || winner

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

    // Scores
    const scoresSection = document.getElementById('modal-scores')
    const scoresBody = document.getElementById('modal-scores-body')
    if (scores) {
        scoresSection.classList.remove('hidden')
        let html = ''
        for (const criterion of ['說服力', '論據', '邏輯', '回應', '表達']) {
            const proScore = scores.pro?.[criterion] || '-'
            const conScore = scores.con?.[criterion] || '-'
            html += `<div class="flex items-center justify-between text-sm px-3 py-1.5 rounded-lg hover:bg-[var(--Primary-10)]">`
            html += `<span class="text-[var(--Text-Muted)] w-16">${criterion}</span>`
            html += `<div class="flex items-center gap-3 flex-1">`
            html += `<span class="w-6 text-right font-bold text-[var(--Primary)]">${proScore}</span>`
            html += `<span class="text-[var(--Text-Muted)]">/</span>`
            html += `<span class="w-6 font-bold text-[var(--Secondary)]">${conScore}</span>`
            html += `</div></div>`
        }
        scoresBody.innerHTML = html
    }

    // Reasoning
    const reasoningSection = document.getElementById('modal-ai-reasoning-section')
    const reasoningEl = document.getElementById('modal-reasoning')
    if (reasoning) {
        reasoningSection.classList.remove('hidden')
        reasoningEl.textContent = reasoning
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

function subscribeSpectatorChannel(roomId) {
    if (spectatorChannel) debateClient.removeChannel(spectatorChannel)
    spectatorChannel = debateClient
        .channel('debate-spectator-' + roomId)
        .on('broadcast', { event: 'spectator_join' }, () => { spectatorCount++; updateSpectatorCountUI() })
        .on('broadcast', { event: 'spectator_leave' }, () => { spectatorCount = Math.max(0, spectatorCount - 1); updateSpectatorCountUI() })
        .on('broadcast', { event: 'spectator_vote' }, (p) => {
            if (p.payload && p.payload.proVotes !== undefined) {
                proVotes = p.payload.proVotes || 0
                conVotes = p.payload.conVotes || 0
            }
            updateSentimentBarUI(); updateSpectatorCountUI()
        })
        .on('broadcast', { event: 'spectator_tally' }, (p) => {
            const t = p.payload; if (t) { proVotes = t.proVotes || 0; conVotes = t.conVotes || 0; spectatorCount = t.spectatorCount || 0; updateSentimentBarUI(); updateSpectatorCountUI() }
        })
        .on('broadcast', { event: 'spectator_reaction' }, (p) => {
            if (p.payload && p.payload.emoji) spawnFloatingReaction(p.payload.emoji)
        })
        .subscribe((status) => {
            if (status === 'SUBSCRIBED') {
                spectatorChannel.send({ type: 'broadcast', event: 'spectator_join', payload: {} })
                if (spectatorChannel) {
                    spectatorChannel.send({ type: 'broadcast', event: 'spectator_tally', payload: { proVotes, conVotes, spectatorCount } })
                }
            }
        })
}

function sendSpectatorReaction(emoji) {
    spawnFloatingReaction(emoji)
    if (spectatorChannel) {
        spectatorChannel.send({ type: 'broadcast', event: 'spectator_reaction', payload: { emoji } })
    }
}

function spawnFloatingReaction(emoji) {
    const container = document.getElementById('reaction-overlay')
    if (!container) return

    const el = document.createElement('div')
    el.textContent = emoji
    const startLeft = Math.floor(Math.random() * 60) + 20 // 20% to 80%
    el.style.cssText = `
        position: absolute;
        bottom: 80px;
        left: ${startLeft}%;
        font-size: 2rem;
        pointer-events: none;
        user-select: none;
        transition: transform 1.8s cubic-bezier(0.25, 1, 0.5, 1), opacity 1.8s ease-out;
        transform: translateY(0) scale(0.8);
        opacity: 1;
        z-index: 50;
    `
    container.appendChild(el)

    requestAnimationFrame(() => {
        const driftX = (Math.random() - 0.5) * 60
        el.style.transform = `translate(${driftX}px, -240px) scale(1.4)`
        el.style.opacity = '0'
    })

    setTimeout(() => {
        el.remove()
    }, 2000)
}

function updateSpectatorCountUI() {
    const el = document.getElementById('spectator-count')
    if (el) el.textContent = spectatorCount + ' 人正在旁觀'
}

function updateSentimentBarUI() {
    const total = proVotes + conVotes
    const proPct = total > 0 ? Math.round((proVotes / total) * 100) : 50
    const conPct = total > 0 ? Math.round((conVotes / total) * 100) : 50
    const pl = document.getElementById('pro-sentiment-label')
    const cl = document.getElementById('con-sentiment-label')
    const pb = document.getElementById('sentiment-pro-bar')
    const cb = document.getElementById('sentiment-con-bar')
    if (pl) pl.textContent = `正方 ${proPct}%`
    if (cl) cl.textContent = `反方 ${conPct}%`
    if (pb) pb.style.width = proPct + '%'
    if (cb) cb.style.width = conPct + '%'
}

function renderVoteButtonsUI() {
    const proBtn = document.getElementById('vote-pro-btn')
    const conBtn = document.getElementById('vote-con-btn')
    const fb = document.getElementById('vote-feedback')

    if (!proBtn || !conBtn) return

    if (myVote === 'pro') {
        proBtn.disabled = false
        proBtn.style.opacity = '1'
        proBtn.style.cursor = 'pointer'
        proBtn.className = 'flex-1 text-xs md:text-sm py-2.5 md:py-2 px-3 flex items-center justify-center gap-1.5 rounded-full font-bold transition-all duration-300 bg-[var(--Primary)] text-white vote-btn-mobile touch-target shadow-md'
        proBtn.innerHTML = '<span class="material-symbols-outlined text-base md:text-lg">check_circle</span><span class="hidden sm:inline">已支持正方 (點擊可取消)</span><span class="sm:hidden">✓ 正方</span>'

        conBtn.disabled = false
        conBtn.style.opacity = '1'
        conBtn.style.cursor = 'pointer'
        conBtn.className = 'flex-1 text-xs md:text-sm py-2.5 md:py-2 px-3 flex items-center justify-center gap-1.5 rounded-full font-bold transition-all duration-300 border border-[var(--Secondary)] text-[var(--Secondary)] bg-transparent hover:bg-[var(--Secondary)] hover:text-white vote-btn-mobile touch-target'
        conBtn.innerHTML = '<span class="material-symbols-outlined text-base md:text-lg">thumb_up</span><span class="hidden sm:inline">改支持反方</span><span class="sm:hidden">改投反方</span>'

        if (fb) {
            fb.classList.remove('hidden')
            fb.innerHTML = '<span class="material-symbols-outlined text-xs align-middle">check_circle</span> 你已支持正方（再次點擊按鈕可取消或改投）'
        }
    } else if (myVote === 'con') {
        proBtn.disabled = false
        proBtn.style.opacity = '1'
        proBtn.style.cursor = 'pointer'
        proBtn.className = 'flex-1 text-xs md:text-sm py-2.5 md:py-2 px-3 flex items-center justify-center gap-1.5 rounded-full font-bold transition-all duration-300 border border-[var(--Primary)] text-[var(--Primary)] bg-transparent hover:bg-[var(--Primary)] hover:text-white vote-btn-mobile touch-target'
        proBtn.innerHTML = '<span class="material-symbols-outlined text-base md:text-lg">thumb_up</span><span class="hidden sm:inline">改支持正方</span><span class="sm:hidden">改投正方</span>'

        conBtn.disabled = false
        conBtn.style.opacity = '1'
        conBtn.style.cursor = 'pointer'
        conBtn.className = 'flex-1 text-xs md:text-sm py-2.5 md:py-2 px-3 flex items-center justify-center gap-1.5 rounded-full font-bold transition-all duration-300 bg-[var(--Secondary)] text-white vote-btn-mobile touch-target shadow-md'
        conBtn.innerHTML = '<span class="material-symbols-outlined text-base md:text-lg">check_circle</span><span class="hidden sm:inline">已支持反方 (點擊可取消)</span><span class="sm:hidden">✓ 反方</span>'

        if (fb) {
            fb.classList.remove('hidden')
            fb.innerHTML = '<span class="material-symbols-outlined text-xs align-middle">check_circle</span> 你已支持反方（再次點擊按鈕可取消或改投）'
        }
    } else {
        proBtn.disabled = false
        proBtn.style.opacity = '1'
        proBtn.style.cursor = 'pointer'
        proBtn.className = 'flex-1 text-xs md:text-sm py-2.5 md:py-2 px-3 flex items-center justify-center gap-1.5 rounded-full font-bold transition-all duration-300 border border-[var(--Primary)] text-[var(--Primary)] bg-transparent hover:bg-[var(--Primary)] hover:text-white vote-btn-mobile touch-target'
        proBtn.innerHTML = '<span class="material-symbols-outlined text-base md:text-lg">thumb_up</span><span class="hidden sm:inline">支持正方</span><span class="sm:hidden">正方</span>'

        conBtn.disabled = false
        conBtn.style.opacity = '1'
        conBtn.style.cursor = 'pointer'
        conBtn.className = 'flex-1 text-xs md:text-sm py-2.5 md:py-2 px-3 flex items-center justify-center gap-1.5 rounded-full font-bold transition-all duration-300 border border-[var(--Secondary)] text-[var(--Secondary)] bg-transparent hover:bg-[var(--Secondary)] hover:text-white vote-btn-mobile touch-target'
        conBtn.innerHTML = '<span class="material-symbols-outlined text-base md:text-lg">thumb_up</span><span class="hidden sm:inline">支持反方</span><span class="sm:hidden">反方</span>'

        if (fb) {
            fb.classList.add('hidden')
        }
    }
}

async function castSpectatorVote(targetSide) {
    if (!currentRoom || !currentRoom.id) return

    const previousSide = myVote
    let newSide = null

    if (myVote === targetSide) {
        newSide = null
    } else {
        newSide = targetSide
    }

    if (previousSide === 'pro') proVotes = Math.max(0, proVotes - 1)
    else if (previousSide === 'con') conVotes = Math.max(0, conVotes - 1)

    if (newSide === 'pro') proVotes++
    else if (newSide === 'con') conVotes++

    myVote = newSide
    hasVoted = (newSide !== null)

    if (newSide) {
        localStorage.setItem('voted_spectator_' + currentRoom.id, newSide)
    } else {
        localStorage.removeItem('voted_spectator_' + currentRoom.id)
    }

    updateSentimentBarUI()
    renderVoteButtonsUI()

    try {
        const res = await fetch('/api/debate/spectator_vote', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                room_id: currentRoom.id,
                side: newSide,
                previous_side: previousSide
            })
        })
        const data = await res.json()
        if (data.success) {
            proVotes = data.pro_votes || 0
            conVotes = data.con_votes || 0
            updateSentimentBarUI()

            if (spectatorChannel) {
                spectatorChannel.send({
                    type: 'broadcast',
                    event: 'spectator_tally',
                    payload: { proVotes, conVotes, spectatorCount }
                })
            }
        }
    } catch (e) {
        console.error('Failed to post spectator vote:', e)
    }
}

window.addEventListener('beforeunload', () => {
    if (spectatorChannel) spectatorChannel.send({ type: 'broadcast', event: 'spectator_leave', payload: {} })
    if (messageSubscription) debateClient.removeChannel(messageSubscription)
    if (roomSubscription) debateClient.removeChannel(roomSubscription)
    if (spectatorChannel) debateClient.removeChannel(spectatorChannel)
})