'use server'

import { createClient } from '@/utils/supabase/server'
import crypto from 'crypto'
import { revalidatePath } from 'next/cache'

// Helper to convert room ID to invite code
export async function roomIdToInviteCode(roomId: string): Promise<string> {
  if (!roomId) return "";
  const cleanId = roomId.replace(/-/g, "").toLowerCase();
  const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ"; // 24 chars
  const hash = crypto.createHash('sha256').update(cleanId).digest('hex');
  let codeChars = [];
  for (let i = 0; i < 9; i++) {
    const val = parseInt(hash.substring(i * 2, i * 2 + 2), 16);
    codeChars.push(ALPHABET[val % ALPHABET.length]);
  }
  const c = codeChars.join("");
  return `${c.substring(0,3)}-${c.substring(3,6)}-${c.substring(6,9)}`;
}

// 1. Create a Custom Debate Room
export async function createDebateRoom(
  title: string,
  description: string,
  stance: 'pro' | 'con',
  visibility: 'public' | 'private'
) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: 'Not authenticated' };

  const roomId = crypto.randomUUID();
  const topicId = `custom_${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`;
  const inviteCode = await roomIdToInviteCode(roomId);

  const roomData = {
    id: roomId,
    topic_id: topicId,
    custom_topic_title: title,
    custom_topic_description: description,
    pro_user_id: stance === 'pro' ? user.id : null,
    con_user_id: stance === 'con' ? user.id : null,
    status: 'waiting',
    current_turn: null, // Starts when opponent joins
    turn_end_at: null,
    phase: 'opening',
    winner: null,
    visibility,
  };

  const { data, error } = await supabase.from('debate_rooms').insert(roomData).select().single();
  if (error) return { error: error.message };

  revalidatePath('/debate');
  return { success: true, room: data };
}

// 2. Join Matchmaking Queue (Simplified matching logic)
export async function joinMatchmakingQueue(stance: 'pro' | 'con') {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: 'Not authenticated' };

  const targetColumn = stance === 'pro' ? 'pro_user_id' : 'con_user_id';
  
  // Find a waiting room missing this role
  const { data: rooms, error: searchError } = await supabase
    .from('debate_rooms')
    .select('*')
    .eq('status', 'waiting')
    .eq('visibility', 'public')
    .is(targetColumn, null)
    .limit(1);

  if (rooms && rooms.length > 0) {
    const room = rooms[0];
    const updates: any = {
      status: 'active',
      current_turn: 'pro',
      turn_end_at: new Date(Date.now() + 210000).toISOString(), // 3.5 mins
    };
    updates[targetColumn] = user.id;

    const { error: updateError } = await supabase
      .from('debate_rooms')
      .update(updates)
      .eq('id', room.id);

    if (updateError) return { error: updateError.message };
    
    // Add start message
    await supabase.from('debate_messages').insert({
        room_id: room.id,
        role: 'system',
        content: '配對成功！雙方已就位，辯論正式開始。請正方開始申論。'
    });
    
    return { matched: true, roomId: room.id };
  } else {
    // Create new room if no match found
    const res = await createDebateRoom("隨機配對辯論", "系統隨機配對", stance, "public");
    if (res.error) return { error: res.error };
    return { matched: false, roomId: res.room.id };
  }
}

// Join room by ID (from waiting list)
export async function joinRoom(roomId: string, stance: 'pro' | 'con') {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return { error: 'Not authenticated' };
    
    const targetColumn = stance === 'pro' ? 'pro_user_id' : 'con_user_id';
    
    const { data: room, error: roomError } = await supabase
        .from('debate_rooms')
        .select('*')
        .eq('id', roomId)
        .single();
        
    if (roomError || !room) return { error: '找不到該房間' };
    if (room.status !== 'waiting') return { error: '該房間已開始或結束' };
    if (room[targetColumn] !== null) return { error: '該位置已被佔用' };
    
    const updates: any = {
      status: 'active',
      current_turn: 'pro',
      turn_end_at: new Date(Date.now() + 210000).toISOString(),
    };
    updates[targetColumn] = user.id;

    const { error: updateError } = await supabase
      .from('debate_rooms')
      .update(updates)
      .eq('id', roomId);

    if (updateError) return { error: updateError.message };
    
    try {
      await supabase.from('debate_messages').insert({
          room_id: room.id,
          role: 'system',
          content: '配對成功！雙方已就位，辯論正式開始。請正方開始申論。'
      });
    } catch (e: any) {
      return { error: `插入訊息失敗: ${e.message}` };
    }
    
    revalidatePath('/debate');
    return { success: true };
}


// Join Room by Invite Code
export async function getRoomByInviteCode(code: string) {
  const supabase = await createClient();
  const normalizedCode = code.trim().toUpperCase();
  
  // Since invite_code is a hash of the room ID and not stored in the DB,
  // we have to fetch waiting/active rooms and find the match.
  const { data: rooms, error } = await supabase
    .from('debate_rooms')
    .select('*')
    .in('status', ['waiting', 'active']);

  if (error || !rooms) return { error: '找不到該房間' };

  for (const room of rooms) {
    const roomCode = await roomIdToInviteCode(room.id);
    if (roomCode === normalizedCode) {
      room.invite_code = roomCode; // attach it for client use
      return { success: true, room };
    }
  }

  return { error: '找不到該房間或房間已結束' };
}

// Get Room Data
export async function getRoom(roomId: string) {
  const supabase = await createClient();
  const { data: room, error } = await supabase
    .from('debate_rooms')
    .select('*')
    .eq('id', roomId)
    .single();

  if (error || !room) {
    return { room: null, error: error?.message || 'Room not found' };
  }

  // Generate invite code dynamically since it's not stored in DB
  room.invite_code = await roomIdToInviteCode(room.id);

  // Fetch usernames manually to avoid join issues if foreign keys are not configured exactly as expected
  if (room.pro_user_id) {
    const { data: proUser } = await supabase.from('users').select('username').eq('user_id', room.pro_user_id).single();
    if (proUser) {
      room.pro_username = proUser.username;
    }
  }
  if (room.con_user_id) {
    const { data: conUser } = await supabase.from('users').select('username').eq('user_id', room.con_user_id).single();
    if (conUser) {
      room.con_username = conUser.username;
    }
  }

  try {
    const { getUserAvatarMetadata } = await import('@/app/actions/user');
    
    if (room.pro_user_id) {
      const meta = await getUserAvatarMetadata(room.pro_user_id);
      if (meta) {
         room.pro_avatar_url = meta.avatar_url;
         room.pro_avatar_type = meta.avatar_type;
         room.pro_avatar_value = meta.avatar_value;
      }
    }
    
    if (room.con_user_id) {
      const meta = await getUserAvatarMetadata(room.con_user_id);
      if (meta) {
         room.con_avatar_url = meta.avatar_url;
         room.con_avatar_type = meta.avatar_type;
         room.con_avatar_value = meta.avatar_value;
      }
    }
  } catch (e) {
    console.error("Error fetching avatars in getRoom:", e);
  }

  // Fetch judgment if it exists
  if (room.status === 'judged' || room.status === 'completed') {
    const { data: judgment } = await supabase
      .from('debate_judgments')
      .select('*')
      .eq('room_id', roomId)
      .single();
      
    if (judgment && !room.judge_result) {
      let scoresObj = judgment.ai_scores;
      if (typeof scoresObj === 'string') {
        try { scoresObj = JSON.parse(scoresObj); } catch(e){}
      }
      const model = (judgment as any).ai_model || (scoresObj && (scoresObj as any)._model);
      room.judge_result = {
        winner: judgment.winner,
        reasoning: judgment.ai_reasoning,
        scores: scoresObj,
        model
      };
    }
  }

  return { room, error: null };
}

// Get Messages
export async function getMessages(roomId: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('debate_messages')
    .select('*')
    .eq('room_id', roomId)
    .order('id', { ascending: true });
  return { messages: data || [], error: error?.message };
}

// Helper to parse message badges (port from Python)
async function parseMessageBadges(messages: any[]) {
  let currentPhase = 'opening';
  let openingProDone = false;
  let openingConDone = false;
  let crossQuestioner = 'pro';
  let proQCount = 0;
  let conACount = 0;
  let conQCount = 0;
  let proACount = 0;

  for (const msg of messages) {
    const role = msg.role;
    const content = msg.content || '';

    if (role === 'system') {
      if (currentPhase === 'opening') {
        if (content.includes('正方已結束')) openingProDone = true;
        if (content.includes('反方已結束')) openingConDone = true;
        if (content.includes('質詢') || (openingProDone && openingConDone)) {
          currentPhase = 'cross_exam';
          crossQuestioner = 'pro';
        }
      } else if (currentPhase === 'cross_exam') {
        if (content.includes('反方質詢') || content.includes('正方已結束質詢') || (content.includes('已結束') && crossQuestioner === 'pro')) {
          crossQuestioner = 'con';
        } else if (content.includes('結論') || content.includes('反方已結束質詢') || (content.includes('已結束') && crossQuestioner === 'con')) {
          currentPhase = 'closing';
        }
      }
      continue;
    }

    if (currentPhase === 'opening') {
      if (role === 'pro') {
        if (!openingProDone) {
          openingProDone = true;
        } else {
          currentPhase = 'cross_exam';
          crossQuestioner = 'pro';
        }
      } else if (role === 'con') {
        if (!openingConDone) {
          openingConDone = true;
        } else {
          currentPhase = 'cross_exam';
        }
      }
      if (openingProDone && openingConDone && currentPhase === 'opening') {
        currentPhase = 'cross_exam';
        crossQuestioner = 'pro';
      }
      continue;
    }

    if (currentPhase === 'cross_exam') {
      if (crossQuestioner === 'pro') {
        if (role === 'pro') {
          proQCount++;
        } else if (role === 'con') {
          if (proQCount === 0) {
            crossQuestioner = 'con';
            conQCount++;
          } else {
            conACount++;
            if (conACount >= 10) {
              crossQuestioner = 'con';
            }
          }
        }
      } else {
        if (role === 'con') {
          conQCount++;
        } else if (role === 'pro') {
          if (conQCount === 0) {
            currentPhase = 'closing';
          } else {
            proACount++;
            if (proACount >= 10) {
              currentPhase = 'closing';
            }
          }
        }
      }
      continue;
    }
  }

  return {
    pro_q_count: proQCount,
    con_a_count: conACount,
    con_q_count: conQCount,
    pro_a_count: proACount,
    cross_questioner: crossQuestioner,
    current_phase: currentPhase
  };
}

async function advanceTurn(roomId: string, currentRole: 'pro' | 'con', isEndTurn = false) {
  const supabase = await createClient();
  const { data: messages } = await supabase.from('debate_messages').select('*').eq('room_id', roomId).order('id', { ascending: true });
  const counts = await parseMessageBadges(messages || []);
  
  const { data: room } = await supabase.from('debate_rooms').select('*').eq('id', roomId).single();
  if (!room) return;
  
  const currentPhase = room.phase;
  let newTurn: 'pro' | 'con' | null = null;
  let newPhase = currentPhase;
  let newQuestioner = room.questioner;
  let systemMsgToInsert = null;

  if (currentPhase === 'opening') {
    if (currentRole === 'pro') {
      newPhase = 'opening';
      newTurn = 'con';
    } else {
      newPhase = 'cross_exam';
      newTurn = 'pro';
      newQuestioner = 'pro';
      systemMsgToInsert = '申論階段結束，進入質詢階段。請正方進行質詢。';
    }
  } else if (currentPhase === 'cross_exam') {
    const questioner = counts.cross_questioner;
    newQuestioner = questioner;
    
    if (questioner === 'pro') {
      if (isEndTurn && currentRole === 'pro') {
        newQuestioner = 'con';
        newTurn = 'con';
        newPhase = 'cross_exam';
        systemMsgToInsert = '正方已結束質詢，換反方質詢。';
      } else if (currentRole === 'pro') {
        newTurn = 'con';
        newPhase = 'cross_exam';
      } else {
        if (counts.pro_q_count >= 10) {
          newQuestioner = 'con';
          newTurn = 'con';
          newPhase = 'cross_exam';
          systemMsgToInsert = '正方已結束質詢，換反方質詢。';
        } else {
          newTurn = 'pro';
          newPhase = 'cross_exam';
        }
      }
    } else {
      if (isEndTurn && currentRole === 'con') {
        newQuestioner = null;
        newTurn = 'pro';
        newPhase = 'closing';
        systemMsgToInsert = '反方已結束質詢，進入結論階段。請正方進行結論。';
      } else if (currentRole === 'con') {
        newTurn = 'pro';
        newPhase = 'cross_exam';
      } else {
        if (counts.con_q_count >= 10) {
          newQuestioner = null;
          newTurn = 'con';
          newPhase = 'closing';
          systemMsgToInsert = '反方已結束質詢，進入結論階段。請反方進行結論。';
        } else {
          newTurn = 'con';
          newPhase = 'cross_exam';
        }
      }
    }
  } else if (currentPhase === 'closing') {
    if (currentRole === 'pro') {
      newPhase = 'closing';
      newTurn = 'con';
    } else {
      newPhase = 'closing';
      newTurn = null;
      systemMsgToInsert = '辯論結束，進入結算階段。';
    }
  }

  const updates: any = {
    current_turn: newTurn,
    phase: newPhase,
  };
  
  if (newTurn === null) {
    updates.status = 'completed';
    updates.turn_end_at = null;
  } else {
    updates.turn_end_at = new Date(Date.now() + 210000).toISOString();
  }

  await supabase.from('debate_rooms').update(updates).eq('id', roomId);
  
  if (systemMsgToInsert) {
    await supabase.from('debate_messages').insert({ room_id: roomId, role: 'system', content: systemMsgToInsert });
  }

  if (newTurn === null) {
    judgeDebate(roomId).catch(err => console.error("Auto judgeDebate error:", err));
  }
}

// Send Message
export async function sendMessage(roomId: string, content: string, currentTurn: 'pro' | 'con') {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: 'Not authenticated' };

  const { data: room } = await supabase.from('debate_rooms').select('*').eq('id', roomId).single();
  if (!room || room.status !== 'active') return { error: 'Room is not active' };
  
  if (room.current_turn !== currentTurn) return { error: '現在不是你的回合' };
  
  const isPro = room.pro_user_id === user.id;
  const isCon = room.con_user_id === user.id;
  
  if (currentTurn === 'pro' && !isPro) return { error: '你不是正方' };
  if (currentTurn === 'con' && !isCon) return { error: '你不是反方' };

  const phase = room.phase || 'opening';
  const minLen = (phase === 'opening' || phase === 'closing') ? 10 : 5;
  const phaseLabel = (phase === 'opening' || phase === 'closing') ? '申論與結論' : '質詢';
  
  if (content.trim().length < minLen) {
    return { error: `發言字數不足（${phaseLabel}至少需要 ${minLen} 個字）` };
  }

  const { error: insertError } = await supabase.from('debate_messages').insert({
    room_id: roomId,
    role: currentTurn,
    sender_id: user.id,
    content: content.trim()
  });

  if (insertError) return { error: insertError.message };
  
  await advanceTurn(roomId, currentTurn, false);
  return { success: true };
}

// End Turn
export async function endTurn(roomId: string, currentTurn: 'pro' | 'con', currentPhase: 'opening' | 'cross_exam' | 'closing') {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: 'Not authenticated' };

  const { data: room } = await supabase.from('debate_rooms').select('*').eq('id', roomId).single();
  if (!room || room.status !== 'active') return { error: 'Room is not active' };
  if (room.current_turn !== currentTurn) return { error: '現在不是你的回合' };

  if (room.phase !== 'cross_exam') {
    return { error: '此階段無法結束回合' };
  }

  const { data: messages } = await supabase.from('debate_messages').select('*').eq('room_id', roomId).order('id', { ascending: true });
  const counts = await parseMessageBadges(messages || []);
  
  const questioner = counts.cross_questioner;
  if (currentTurn !== questioner) {
    return { error: '答辯方無法主動跳過回答，必須回應提問或等待限時結束' };
  }

  if (currentTurn === 'pro' && counts.pro_q_count < 1) {
    return { error: '身為質詢方，您至少需要問一個問題才能結束回合' };
  }
  if (currentTurn === 'con' && counts.con_q_count < 1) {
    return { error: '身為質詢方，您至少需要問一個問題才能結束回合' };
  }

  await advanceTurn(roomId, currentTurn, true);
  return { success: true };
}

// Cast Spectator Vote
export async function castSpectatorVote(roomId: string, stance: 'pro' | 'con') {
  const supabase = await createClient();
  const { data: room } = await supabase.from('debate_rooms').select('spectator_pro_votes, spectator_con_votes').eq('id', roomId).single();
  if (!room) return { error: 'Room not found' };

  const updates = stance === 'pro' 
    ? { spectator_pro_votes: room.spectator_pro_votes + 1 }
    : { spectator_con_votes: room.spectator_con_votes + 1 };

  const { error } = await supabase.from('debate_rooms').update(updates).eq('id', roomId);
  if (error) return { error: error.message };
  return { success: true };
}

// Get Waiting Rooms
export async function getWaitingRooms() {
  const supabase = await createClient();
  // Simply join users table for author names if possible, else just return raw data
  const { data, error } = await supabase
    .from('debate_rooms')
    .select('*')
    .eq('status', 'waiting')
    .eq('visibility', 'public')
    .order('created_at', { ascending: false });
    
  return { rooms: data || [], error: error?.message };
}

// Get Leaderboard
export async function getLeaderboard() {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('users')
    .select('username, elo_rating, debate_wins')
    .order('elo_rating', { ascending: false })
    .limit(5);
    
  return { leaderboard: data || [], error: error?.message };
}

const JUDGE_SYSTEM_PROMPT = `你是一位專業的辯論評審。你將收到一場三階段辯論的完整內容，包含議題文章、正反雙方論點（依申論→質詢→結論順序排列），以及觀眾投票趨勢（僅供參考）。

辯論結構說明：
- 申論階段 [申論]：雙方各自提出核心論點與立場
- 質詢階段 [質詢]：雙方互相挑戰、回應對方論點
- 結論階段 [結論]：雙方總結並做最終說服

請從以下五個面向評分（每項 1-10 分）：
1. 說服力：論點是否令人信服
2. 論據：是否有充分的事實、數據或引用支持
3. 邏輯：推理是否嚴謹、前後一致
4. 回應：是否有效回應對方的論點
5. 表達：語言組織和修辭能力

請嚴格根據辯論內容評判，不受觀眾投票影響。如果雙方實力接近，可判平手。

你必須回傳以下 JSON 格式（不得包含其他文字）：
{
  "winner": "pro" 或 "con" 或 "tie",
  "scores": {
    "pro": {"說服力": X, "論據": X, "邏輯": X, "回應": X, "表達": X},
    "con": {"說服力": X, "論據": X, "邏輯": X, "回應": X, "表達": X}
  },
  "reasoning": "詳細的評審理由..."
}`;

function _phaseForIndex(idx: number): string {
    if (idx <= 2) return "申論";
    if (idx <= 6) return "質詢";
    return "結論";
}

function _buildPrompt(room: any, messages: any[]): string {
    let parts: string[] = [];

    parts.push("## 辯論議題\n");
    parts.push(`標題：${room.custom_topic_title || '無標題'}\n`);
    if (room.custom_topic_description) {
        parts.push(`內容：${room.custom_topic_description.substring(0, 2000)}\n`);
    }

    let voterParts: string[] = ["\n## 觀眾投票趨勢\n"];
    const proVotes = room.spectator_pro_votes || 0;
    const conVotes = room.spectator_con_votes || 0;
    const total = proVotes + conVotes;
    
    if (total > 0) {
        const proPct = Math.round((proVotes / total) * 100);
        const conPct = Math.round((conVotes / total) * 100);
        voterParts.push(`正方支持率：${proPct}%（${proVotes} 票）\n`);
        voterParts.push(`反方支持率：${conPct}%（${conVotes} 票）\n`);
    } else {
        voterParts.push("尚無觀眾投票\n");
    }
    voterParts.push("（觀眾投票僅供參考，請勿因此偏頗）\n");

    const proMsgs = messages.filter(m => m.role === 'pro');
    const conMsgs = messages.filter(m => m.role === 'con');

    if (proMsgs.length > 0) {
        parts.push("\n## 正方論點（贊成）\n");
        proMsgs.forEach((m, i) => {
            const idx = messages.indexOf(m) + 1;
            const phaseLabel = _phaseForIndex(idx);
            let content = m.content || "";
            if (content.length > 2000) content = content.substring(0, 2000) + "...(過長省略)";
            parts.push(`${idx}. [${phaseLabel}] ${content}\n`);
        });
    }

    if (conMsgs.length > 0) {
        parts.push("\n## 反方論點（反對）\n");
        conMsgs.forEach((m, i) => {
            const idx = messages.indexOf(m) + 1;
            const phaseLabel = _phaseForIndex(idx);
            let content = m.content || "";
            if (content.length > 2000) content = content.substring(0, 2000) + "...(過長省略)";
            parts.push(`${idx}. [${phaseLabel}] ${content}\n`);
        });
    }

    return parts.join("") + voterParts.join("");
}

export async function judgeDebate(roomId: string) {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return { error: 'Not authenticated' };

    const { data: room, error: roomError } = await supabase
        .from('debate_rooms')
        .select('*')
        .eq('id', roomId)
        .single();
        
    if (roomError || !room) return { error: '找不到該房間' };
    
    const { data: existingJudgment } = await supabase
        .from('debate_judgments')
        .select('*')
        .eq('room_id', roomId)
        .maybeSingle();

    if (existingJudgment) {
        let scoresObj = existingJudgment.ai_scores;
        if (typeof scoresObj === 'string') {
            try { scoresObj = JSON.parse(scoresObj); } catch(e){}
        }
        const model = (existingJudgment as any).ai_model || (scoresObj && (scoresObj as any)._model);
        const resultObj = {
            winner: existingJudgment.winner,
            reasoning: existingJudgment.ai_reasoning,
            scores: scoresObj,
            model
        };
        return { success: true, result: resultObj, winner: existingJudgment.winner };
    }
    
    if (room.status !== 'completed' && room.status !== 'judged') {
        return { error: '辯論尚未結束' };
    }

    const { data: messages, error: msgError } = await supabase
        .from('debate_messages')
        .select('*')
        .eq('room_id', roomId)
        .order('id', { ascending: true });

    if (msgError) return { error: '無法取得對話紀錄' };

    const prompt = _buildPrompt(room, messages || []);
    
    const apiKey = process.env.NVAPI_KEY;
    if (!apiKey) {
        return { error: '伺服器未設定 NVAPI_KEY' };
    }

    try {
        const candidateModels = [
            "openai/gpt-oss-120b",
            "nvidia/nemotron-3-super-120b-a12b",
            "google/gemma-4-31b-it"
        ];

        let content: string | null = null;
        let usedModel: string = '';
        let lastErrorMsg = '';

        for (const model of candidateModels) {
        try {
            console.log(`[Judge AI] Requesting evaluation from model: ${model}...`);
            const response = await fetch("https://integrate.api.nvidia.com/v1/chat/completions", {
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${apiKey}`,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    model,
                    messages: [
                        { role: "system", content: JUDGE_SYSTEM_PROMPT },
                        { role: "user", content: prompt }
                    ],
                    temperature: 0.3,
                    max_tokens: 2000
                }),
                signal: AbortSignal.timeout(20000)
            });

            if (!response.ok) {
                const errorText = await response.text();
                console.error(`[Judge AI] Model ${model} returned error: ${response.status} ${response.statusText} - ${errorText}`);
                lastErrorMsg = `Nvidia API (${model}) 錯誤: ${response.status}`;
                continue;
            }

            const data = await response.json();
            const resContent = data?.choices?.[0]?.message?.content;
            if (resContent && typeof resContent === 'string' && resContent.trim().length > 0) {
                content = resContent;
                usedModel = model;
                console.log(`[Judge AI] Successfully received response from model: ${model}`);
                break;
            } else {
                console.error(`[Judge AI] Model ${model} returned invalid/empty response:`, data);
                lastErrorMsg = `Nvidia API (${model}) 回傳內容為空`;
            }
        } catch (err: any) {
            console.error(`[Judge AI] Model ${model} failed with exception:`, err);
            lastErrorMsg = `Nvidia API (${model}) 呼叫超時或失敗`;
        }
    }

    if (!content) {
        return { error: `AI 評分服務暫時無法回應（備援模型皆嘗試失敗）: ${lastErrorMsg}` };
    }
        
        let resultObj: any;
        try {
            content = content.trim();
            if (content.startsWith("```json")) {
                content = content.substring(7);
            } else if (content.startsWith("```")) {
                content = content.substring(3);
            }
            if (content.endsWith("```")) {
                content = content.substring(0, content.length - 3);
            }
            resultObj = JSON.parse(content);
        } catch (e) {
             const match = content.match(/```(?:json)?\s*([\s\S]*?)```/);
             if (match) {
                 try {
                     resultObj = JSON.parse(match[1]);
                 } catch (e2) {
                     return { error: '無法解析 AI 評分結果' };
                 }
             } else {
                 return { error: '無法解析 AI 評分結果' };
             }
        }
        
        resultObj.model = usedModel;
        const winner = resultObj.winner;
        
        const spectatorPro = room.spectator_pro_votes || 0;
        const spectatorCon = room.spectator_con_votes || 0;
        let spectatorWinner = "tie";
        if (spectatorPro > spectatorCon) spectatorWinner = "pro";
        else if (spectatorCon > spectatorPro) spectatorWinner = "con";

        const scoresToStore = typeof resultObj.scores === 'object' && resultObj.scores !== null
            ? { ...resultObj.scores, _model: usedModel }
            : resultObj.scores;

        const { error: insertError } = await supabase
            .from('debate_judgments')
            .upsert({
                room_id: roomId,
                winner: winner,
                ai_reasoning: resultObj.reasoning,
                ai_scores: scoresToStore,
                spectator_winner: spectatorWinner,
                spectator_pro_votes: spectatorPro,
                spectator_con_votes: spectatorCon,
                judged_at: new Date().toISOString()
            }, { onConflict: 'room_id' });

        if (insertError) {
            console.error("Error inserting into debate_judgments:", insertError);
            // Optionally, we could return here, but let's continue to update the room
        }
        
        const updates = {
            winner: winner,
            status: 'judged'
        };

        const { error: updateError } = await supabase
            .from('debate_rooms')
            .update(updates)
            .eq('id', roomId);
            
        if (updateError) return { error: `更新資料庫失敗: ${updateError.message}` };
        
        revalidatePath(`/debate/${roomId}`);
        revalidatePath(`/debate/spectate/${roomId}`);
        
        return { success: true, result: resultObj, winner };

    } catch (error: any) {
        console.error("Judge API Error:", error);
        return { error: `呼叫評分 API 發生例外錯誤: ${error.message}` };
    }
}
