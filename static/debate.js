const { createClient } = supabase

const supabaseUrl = 'https://cdzyyjqfblkiwlxgdnki.supabase.co'
const supabaseKey = 'sb_publishable_H3kC394WZBm-0DqQnUiVmQ_hGEIM7-D'
const debateClient = createClient(supabaseUrl, supabaseKey)

window.debateClient = debateClient

let currentMatchState = 'idle'
let queueSubscription = null
let currentUserId = null

function updateMatchUI(state, detail) {
    const findBtn = document.getElementById('find-match-btn')
    const cancelBtn = document.getElementById('cancel-match-btn')
    const statusArea = document.getElementById('match-status-area')

    currentMatchState = state

    switch (state) {
        case 'idle':
            if (findBtn) {
                findBtn.disabled = false
                findBtn.classList.remove('hidden')
                findBtn.innerHTML = `
                    <span class="material-symbols-outlined">swords</span>
                    尋找辯論對手
                `
            }
            if (cancelBtn) cancelBtn.classList.add('hidden')
            if (statusArea) statusArea.innerHTML = ''
            break

        case 'searching':
            if (findBtn) {
                findBtn.disabled = true
                findBtn.classList.remove('hidden')
                findBtn.innerHTML = `
                    <span class="material-symbols-outlined animate-spin">progress_activity</span>
                    正在尋找對手...
                `
            }
            if (cancelBtn) cancelBtn.classList.remove('hidden')
            if (statusArea) {
                statusArea.innerHTML = `
                    <div class="card p-6 text-center">
                        <span class="material-symbols-outlined text-4xl text-[var(--Primary)] animate-pulse">psychology</span>
                        <p class="mt-4 text-sm text-[var(--Text-Muted)]">已加入配對佇列</p>
                        <p class="mt-1 text-xs text-[var(--Text-Muted)]">等待持相反立場的辯論者加入...</p>
                        <div class="mt-4 flex justify-center gap-1">
                            <div class="w-2 h-2 rounded-full bg-[var(--Primary)] animate-pulse" style="animation-delay:0ms"></div>
                            <div class="w-2 h-2 rounded-full bg-[var(--Primary)] animate-pulse" style="animation-delay:200ms"></div>
                            <div class="w-2 h-2 rounded-full bg-[var(--Primary)] animate-pulse" style="animation-delay:400ms"></div>
                        </div>
                    </div>
                `
            }
            break

        case 'matched':
            unsubscribeQueue()
            if (findBtn) findBtn.classList.add('hidden')
            if (cancelBtn) cancelBtn.classList.add('hidden')
            if (statusArea && detail) {
                statusArea.innerHTML = `
                    <div class="card p-6 text-center">
                        <span class="material-symbols-outlined text-4xl text-green-500">handshake</span>
                        <p class="mt-4 font-bold text-[var(--Text)]">已配對成功！</p>
                        <p class="mt-2 text-sm text-[var(--Text-Muted)]">對手：${detail.opponent || '未知'}</p>
                        <p class="mt-1 text-sm text-[var(--Text-Muted)]">房間 ID：${detail.room_id || '-'}</p>
                        <button onclick="window.location.href='/debate_room/${detail.room_id}'"
                                class="btn-primary mt-4 w-full flex items-center justify-center gap-2">
                            <span class="material-symbols-outlined">login</span>
                            進入辯論房間
                        </button>
                        <button onclick="window.open('/debate_room/${detail.room_id}/spectate', '_blank')"
                                class="btn-secondary mt-2 w-full flex items-center justify-center gap-2 text-xs !py-2">
                            <span class="material-symbols-outlined text-sm">visibility</span>
                            另開旁觀視窗
                        </button>
                    </div>
                `
            }
            break

        case 'error':
            unsubscribeQueue()
            if (findBtn) {
                findBtn.disabled = false
                findBtn.classList.remove('hidden')
                findBtn.innerHTML = `
                    <span class="material-symbols-outlined">swords</span>
                    尋找辯論對手
                `
            }
            if (cancelBtn) cancelBtn.classList.add('hidden')
            if (statusArea) {
                statusArea.innerHTML = `
                    <div class="card p-6 text-center border-red-400">
                        <span class="material-symbols-outlined text-4xl text-red-400">error</span>
                        <p class="mt-4 text-sm text-red-400">${detail || '配對發生錯誤，請稍後再試'}</p>
                    </div>
                `
            }
            break
    }
}

function subscribeQueue(userId, topicId) {
    unsubscribeQueue()

    queueSubscription = debateClient
        .channel('matchmaking-' + userId)
        .on(
            'postgres_changes',
            {
                event: 'INSERT',
                schema: 'public',
                table: 'debate_rooms'
            },
            (payload) => {
                console.log('Realtime INSERT payload:', payload)

                const room = payload.new || payload.event ? payload.new || payload : null
                if (!room || !room.id) return

                const isMyRoom = room.pro_user_id === userId || room.con_user_id === userId
                if (!isMyRoom) return

                console.log('Match found via Realtime! Room:', room.id)
                const opponent = room.pro_user_id === userId
                    ? room.con_user_id
                    : room.pro_user_id

                updateMatchUI('matched', {
                    room_id: room.id,
                    opponent: opponent || '對手已找到'
                })
            }
        )
        .subscribe((status) => {
            console.log('Realtime subscription status:', status)
        })
}

function unsubscribeQueue() {
    if (queueSubscription) {
        debateClient.removeChannel(queueSubscription)
        queueSubscription = null
    }
}

async function joinMatchmakingQueue(topicId) {
    try {
        const res = await fetch('/get_current_user')
        const user = await res.json()
        if (!user.logged_in) {
            updateMatchUI('error', '請先登入再參與辯論配對')
            return
        }
        currentUserId = user.user_id
    } catch (err) {
        updateMatchUI('error', '無法驗證登入狀態')
        return
    }

    updateMatchUI('searching')

    try {
        const res = await fetch('/api/matchmake/join', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ topic_id: topicId })
        })
        const result = await res.json()

        if (result.matched) {
            updateMatchUI('matched', {
                room_id: result.room_id,
                opponent: result.opponent || '對手已找到'
            })
        } else {
            subscribeQueue(currentUserId, topicId)
        }
    } catch (err) {
        console.error('Matchmaking error:', err)
        updateMatchUI('error', '配對請求失敗，請檢查網路連線')
    }
}

async function cancelMatchmaking() {
    unsubscribeQueue()
    try {
        await fetch('/api/matchmake/leave', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' }
        })
        updateMatchUI('idle')
    } catch (err) {
        console.error('Cancel matchmaking error:', err)
    }
}

function initDebateLobby() {
    if (typeof debateClient === 'undefined') {
        console.error('Supabase client not available')
    }
}

// ── Custom Debate ─────────────────────────────────

async function createCustomDebate() {
    const title = document.getElementById('custom-debate-title')
    const desc = document.getElementById('custom-debate-desc')
    const stanceRadios = document.getElementsByName('custom-debate-stance')
    const visibilityRadios = document.getElementsByName('custom-debate-visibility')

    if (!title || !title.value.trim()) {
        alert('請輸入辯論主題')
        title?.focus()
        return
    }

    let stance = 'pro'
    for (const r of stanceRadios) {
        if (r.checked) { stance = r.value; break }
    }

    let visibility = 'public'
    for (const r of visibilityRadios) {
        if (r.checked) { visibility = r.value; break }
    }

    const btn = document.getElementById('create-custom-debate-btn')
    if (btn) { btn.disabled = true; btn.innerHTML = '<span class="material-symbols-outlined animate-spin">progress_activity</span> 建立中...' }

    try {
        const res = await fetch('/api/debate/create_custom_room', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                title: title.value.trim(),
                description: desc ? desc.value.trim() : '',
                stance: stance,
                visibility: visibility
            })
        })
        const data = await res.json()

        if (data.success) {
            // Clear form
            title.value = ''
            if (desc) desc.value = ''

            // Generate invite link
            const inviteUrl = `${window.location.origin}/debate_room/${data.room_id}?invite=1`

            // Show success with invite link area
            const statusArea = document.getElementById('match-status-area')
            if (statusArea) {
                const inviteBlock = data.visibility === 'private'
                    ? `<div class="mt-2 pt-3 border-t border-[var(--Card-Border)]">
                        <p class="text-xs text-[var(--Text-Muted)] mb-2">私人房間 — 只有透過此連結才能加入</p>
                        <div class="flex gap-2">
                            <input type="text" class="flex-1 px-3 py-1.5 text-xs rounded-lg border border-[var(--Card-Border)] bg-[var(--Background)] text-[var(--Text-Muted)] select-all cursor-text font-mono truncate" value="${inviteUrl}" onclick="this.select()" readonly>
                            <button onclick="copyInviteLink('${inviteUrl}', this)"
                                    class="btn-secondary !px-3 !py-1.5 text-xs flex items-center gap-1 flex-shrink-0">
                                <span class="material-symbols-outlined text-sm">content_copy</span>
                                複製
                            </button>
                        </div>
                       </div>`
                    : `<div class="mt-2 pt-3 border-t border-[var(--Card-Border)]">
                        <p class="text-xs text-[var(--Text-Muted)] mb-2">公開房間 — 大廳可見，也可用連結邀請</p>
                        <div class="flex gap-2">
                            <input type="text" class="flex-1 px-3 py-1.5 text-xs rounded-lg border border-[var(--Card-Border)] bg-[var(--Background)] text-[var(--Text-Muted)] select-all cursor-text font-mono truncate" value="${inviteUrl}" onclick="this.select()" readonly>
                            <button onclick="copyInviteLink('${inviteUrl}', this)"
                                    class="btn-secondary !px-3 !py-1.5 text-xs flex items-center gap-1 flex-shrink-0">
                                <span class="material-symbols-outlined text-sm">content_copy</span>
                                複製
                            </button>
                        </div>
                       </div>`

                statusArea.innerHTML = `
                    <div class="card p-6 text-center">
                        <span class="material-symbols-outlined text-4xl text-[var(--Primary)]">handshake</span>
                        <p class="mt-4 font-bold text-[var(--Text)]">辯論房間已建立！</p>
                        <p class="mt-2 text-sm text-[var(--Text-Muted)]">${data.visibility === 'private' ? '🔒 私人房間 — 僅可透過邀請連結加入' : '公開房間 — 大廳可見'}</p>
                        <button onclick="window.location.href='/debate_room/${data.room_id}'"
                                class="btn-primary mt-4 w-full flex items-center justify-center gap-2">
                            <span class="material-symbols-outlined">login</span>
                            進入房間等待
                        </button>
                        ${inviteBlock}
                    </div>
                `
            }
            // Refresh waiting rooms (private rooms won't show)
            loadWaitingRooms()
        } else {
            alert(data.error || '建立失敗')
        }
    } catch (err) {
        console.error('Create custom debate error:', err)
        alert('建立失敗，請檢查網路連線')
    } finally {
        if (btn) { btn.disabled = false; btn.innerHTML = '<span class="material-symbols-outlined">add_circle</span> 建立辯論房間' }
    }
}

function copyInviteLink(url, btn) {
    if (navigator.clipboard) {
        navigator.clipboard.writeText(url).then(() => {
            const original = btn.innerHTML
            btn.innerHTML = '<span class="material-symbols-outlined text-sm">check</span>已複製'
            setTimeout(() => { btn.innerHTML = original }, 2000)
        }).catch(() => {})
    }
}

async function loadWaitingRooms() {
    const container = document.getElementById('waiting-rooms-list')
    if (!container) return

    try {
        const res = await fetch('/api/debate/get_waiting_rooms', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' }
        })
        const data = await res.json()
        const rooms = data.rooms || []

        if (rooms.length === 0) {
            container.innerHTML = `
                <div class="text-center py-8 text-[var(--Text-Muted)]">
                    <span class="material-symbols-outlined text-3xl">forum</span>
                    <p class="mt-2 text-sm">目前沒有等待中的辯論</p>
                </div>
            `
            return
        }

        // Get current user to filter out own rooms
        let currentUserId = null
        try {
            const userRes = await fetch('/get_current_user')
            const userData = await userRes.json()
            if (userData.logged_in) currentUserId = userData.user_id
        } catch (e) {}

        let html = ''
        for (const room of rooms) {
            // Skip rooms created by the current user
            if (room.pro_user_id === currentUserId || room.con_user_id === currentUserId) continue

            const creator = room.pro_user_id || room.con_user_id || '未知'
            const title = room.custom_topic_title || '自訂辯論'
            const desc = room.custom_topic_description || ''
            const openSide = room.pro_user_id === null ? '正方' : '反方'

            html += `
                <div class="card p-4 flex items-start gap-4">
                    <div class="flex-1 min-w-0">
                        <p class="font-bold text-sm text-[var(--Text)] truncate">${escapeHtml(title)}</p>
                        ${desc ? `<p class="text-xs text-[var(--Text-Muted)] mt-1 line-clamp-2">${escapeHtml(desc)}</p>` : ''}
                        <p class="text-xs text-[var(--Text-Muted)] mt-1">需要 <span class="font-bold text-[var(--Primary)]">${openSide}</span> 辯手</p>
                    </div>
                    <button onclick="joinCustomRoom('${room.id}')"
                            class="btn-primary text-xs !py-1.5 !px-3 flex items-center gap-1 flex-shrink-0">
                        <span class="material-symbols-outlined text-sm">login</span>
                        加入
                    </button>
                </div>
            `
        }

        container.innerHTML = html || '<div class="text-center py-8 text-[var(--Text-Muted)]"><p class="text-sm">沒有可加入的辯論</p></div>'
    } catch (err) {
        console.error('loadWaitingRooms error:', err)
        container.innerHTML = '<div class="text-center py-4 text-red-400 text-sm">載入失敗</div>'
    }
}

async function joinCustomRoom(roomId) {
    const btn = event?.target?.closest?.('button') || document.querySelector(`button[onclick*="'${roomId}'"]`)
    if (btn) { btn.disabled = true; btn.innerHTML = '<span class="material-symbols-outlined animate-spin text-sm">progress_activity</span> 加入中...' }

    try {
        const res = await fetch('/api/debate/join_custom_room', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ room_id: roomId })
        })
        const data = await res.json()

        if (data.success) {
            window.location.href = `/debate_room/${data.room_id}`
        } else {
            alert(data.error || '加入失敗')
            if (btn) { btn.disabled = false; btn.innerHTML = '加入' }
            loadWaitingRooms()
        }
    } catch (err) {
        console.error('joinCustomRoom error:', err)
        alert('加入失敗')
        if (btn) { btn.disabled = false; btn.innerHTML = '加入' }
    }
}

function escapeHtml(str) {
    const div = document.createElement('div')
    div.textContent = str
    return div.innerHTML
}

// ── Join by 9-Letter Invite Code ───────────────────────

function openJoinByCodeModal(mode) {
    const modal = document.getElementById('join-code-modal')
    if (modal) {
        modal.classList.remove('hidden')
        const input = document.getElementById('invite-code-input')
        if (input) {
            input.value = ''
            input.focus()
        }
        const err = document.getElementById('join-code-error')
        if (err) err.classList.add('hidden')

        const specBtn = document.getElementById('modal-spectate-btn')
        const joinBtn = document.getElementById('modal-join-btn')
        if (mode === 'spectate') {
            if (specBtn) specBtn.classList.add('ring-2', 'ring-[var(--Primary)]')
            if (joinBtn) joinBtn.classList.remove('ring-2', 'ring-[var(--Primary)]')
        } else {
            if (specBtn) specBtn.classList.remove('ring-2', 'ring-[var(--Primary)]')
            if (joinBtn) joinBtn.classList.remove('ring-2', 'ring-[var(--Primary)]')
        }
    }
}

function closeJoinByCodeModal() {
    const modal = document.getElementById('join-code-modal')
    if (modal) modal.classList.add('hidden')
}

function formatInviteCodeInput(input) {
    let val = input.value.toUpperCase().replace(/[^A-Z0-9]/g, '')
    if (val.length > 36) val = val.substring(0, 36)
    if (val.length <= 9) {
        let formatted = ''
        if (val.length > 6) {
            formatted = `${val.substring(0, 3)}-${val.substring(3, 6)}-${val.substring(6)}`
        } else if (val.length > 3) {
            formatted = `${val.substring(0, 3)}-${val.substring(3)}`
        } else {
            formatted = val
        }
        input.value = formatted
    } else {
        input.value = val
    }
}

async function submitJoinByCode() {
    const input = document.getElementById('invite-code-input')
    const errEl = document.getElementById('join-code-error')
    if (!input) return
    const rawVal = input.value.trim()
    const cleanCode = rawVal.replace(/-/g, '').toUpperCase()

    if (cleanCode.length !== 9 && cleanCode.length !== 32) {
        if (errEl) {
            errEl.textContent = '請輸入完整的 9 位英文字母邀請碼'
            errEl.classList.remove('hidden')
        }
        return
    }

    if (errEl) errEl.classList.add('hidden')

    try {
        const res = await fetch('/api/debate/join_by_code', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ code: rawVal })
        })
        const data = await res.json()

        if (data.success) {
            window.location.href = `/debate_room/${data.room_id}`
        } else {
            if (errEl) {
                errEl.textContent = data.error || '加入房間失敗'
                errEl.classList.remove('hidden')
            }
        }
    } catch (e) {
        if (errEl) {
            errEl.textContent = '連線失敗，請稍後再試'
            errEl.classList.remove('hidden')
        }
    }
}

async function submitSpectateByCodeFromLobby() {
    const input = document.getElementById('invite-code-input')
    const errEl = document.getElementById('join-code-error')
    if (!input) return
    const rawVal = input.value.trim()

    if (!rawVal) {
        if (errEl) {
            errEl.textContent = '請輸入 9 位邀請碼或房間 ID'
            errEl.classList.remove('hidden')
        }
        return
    }

    if (errEl) errEl.classList.add('hidden')

    try {
        const res = await fetch('/api/debate/spectate_by_code', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ code: rawVal })
        })
        const data = await res.json()

        if (data.success && data.room_id) {
            window.location.href = `/debate_room/${data.room_id}/spectate`
        } else {
            if (errEl) {
                errEl.textContent = data.error || '找不到對應的辯論房間'
                errEl.classList.remove('hidden')
            }
        }
    } catch (e) {
        if (errEl) {
            errEl.textContent = '連線失敗，請稍後再試'
            errEl.classList.remove('hidden')
        }
    }
}

async function loadLeaderboard() {
    const listEl = document.getElementById('leaderboard-list')
    if (!listEl) return

    try {
        const res = await fetch('/api/debate/leaderboard')
        const data = await res.json()
        const leaderboard = data.leaderboard || []

        if (leaderboard.length === 0) {
            listEl.innerHTML = '<div class="text-center py-3 text-xs text-[var(--Text-Muted)]">暫無辯手排名</div>'
            const badgeEl = document.getElementById('leaderboard-count-badge')
            if (badgeEl) {
                badgeEl.textContent = 'TOP 0'
            }
            return
        }

        const rankBadges = ['🥇', '🥈', '🥉']
        let html = ''
        leaderboard.forEach((item, idx) => {
            const rankIcon = idx < 3 ? rankBadges[idx] : `<span class="w-4 h-4 rounded-full bg-[var(--Card-Border)] text-[var(--Text-Muted)] text-[10px] font-bold inline-flex items-center justify-center">${idx + 1}</span>`
            const r = item.rank || {}
            const div = document.createElement('div')
            div.textContent = item.username
            const safeName = div.innerHTML

            html += `
                <div class="flex items-center justify-between p-2.5 rounded-xl bg-[var(--Background)] border border-[var(--Card-Border)] hover:border-[var(--Primary-30)] transition-colors">
                    <div class="flex items-center gap-2.5 min-w-0">
                        <div class="flex-shrink-0 w-5 text-center font-bold text-sm">${rankIcon}</div>
                        <div class="min-w-0 flex-1">
                            <div class="text-xs font-bold text-[var(--Text)] truncate">${safeName}</div>
                            <div class="text-[10px] ${r.color || 'text-slate-400'} flex items-center gap-0.5 mt-0.5">
                                <span class="material-symbols-outlined text-[12px]">${r.icon || 'workspace_premium'}</span>
                                <span>${r.title || '拍桌有用嗎'}</span>
                            </div>
                        </div>
                    </div>
                    <div class="text-right flex-shrink-0 ml-2">
                        <div class="text-xs font-mono font-black text-[var(--Primary)]">${item.elo} <span class="text-[9px] font-normal text-[var(--Text-Muted)]">分</span></div>
                        <div class="text-[9px] text-[var(--Text-Muted)]">${item.wins}勝 ${item.losses}敗 ${item.draws || 0}和</div>
                    </div>
                </div>
            `
        })
        listEl.innerHTML = html
        const badgeEl = document.getElementById('leaderboard-count-badge')
        if (badgeEl) {
            badgeEl.textContent = `TOP ${leaderboard.length}`
        }
    } catch (e) {
        console.error('loadLeaderboard error:', e)
        listEl.innerHTML = '<div class="text-center py-3 text-xs text-red-400">載入榜單失敗</div>'
    }
}

function toggleRankExplanation(event) {
    if (event) event.preventDefault()
    const panel = document.getElementById('rank-explanation-panel')
    const icon = document.getElementById('rank-exp-icon')
    if (panel) {
        const isHidden = panel.classList.contains('hidden')
        if (isHidden) {
            panel.classList.remove('hidden')
            if (icon) icon.style.transform = 'rotate(180deg)'
        } else {
            panel.classList.add('hidden')
            if (icon) icon.style.transform = 'rotate(0deg)'
        }
    }
}

document.addEventListener('DOMContentLoaded', () => {
    loadLeaderboard()
})