export interface CommentReply {
  id: string;
  author: string;
  text: string;
  date: string;
  likes: string[];
}

export interface Comment {
  id: string;
  author: string;
  text: string;
  date: string;
  likes: string[];
  replies?: CommentReply[];
}

export interface PollOption {
  id: number;
  text: string;
  votes: string[]; // array of user_ids who voted for this
}

export interface Poll {
  options: PollOption[];
}

export interface NewsQuote {
  title?: string;
  url?: string;
  source?: string;
  summary?: string;
  [key: string]: any;
}

export interface AsyncDebate {
  title: string;
  background: string;
}

export interface AsyncDebatePost {
  id: string;
  article_id: string;
  user_id: string;
  title: string;
  content: string;
  stance: 'pro' | 'con' | 'neutral';
  parent_post_id: string | null;
  liked_by_users: string[];
  created_at: string;
  updated_at: string;
  author_profile?: UserProfile;
  replies?: AsyncDebatePost[];
}

export interface Article {
  id: string;
  title: string;
  content: string;
  imgs: string[];
  hashtags: string[];
  yt_id?: string | null;
  ai_summary: string;
  date: string; // "YYYY-MM-DD" or ISO string
  likes: string[]; // array of user_ids
  comments: Comment[];
  views: number;
  pinned: boolean;
  disabled: boolean;
  poll: Poll | null;
  async_debate?: AsyncDebate | null;
  news_quote: NewsQuote[];
  comment_summary: string | null;
  isPlaceholder?: boolean;
  author?: string;
}

export interface ArticleWithScore extends Article {
  _score?: number;
  _comment_count?: number;
}

export interface Notification {
  id: string;
  created_at: string;
  user_id: string;
  type: string;
  title: string;
  body: string | null;
  link: string | null;
  actor_username: string | null;
  read: boolean;
}

// --- Debate System Types ---

export interface DebateRoom {
  id: string;
  created_at?: string;
  topic_id?: string | null;
  title: string;
  description?: string | null;
  pro_user_id: string;
  con_user_id: string | null;
  status: 'waiting' | 'active' | 'completed' | 'cancelled';
  current_turn: 'pro' | 'con' | null;
  turn_end_at: string | null;
  phase: 'opening' | 'cross_exam' | 'closing';
  winner: 'pro' | 'con' | 'tie' | null;
  visibility: 'public' | 'private';
  invite_code?: string | null;
  spectator_pro_votes: number;
  spectator_con_votes: number;
  questioner?: 'pro' | 'con' | null;
  judge_result?: any | null;
  pro_stance_label?: string;
  con_stance_label?: string;
}

export interface DebateMessage {
  id: number;
  created_at?: string;
  room_id: string;
  role: 'pro' | 'con' | 'system';
  user_id?: string | null;
  content: string;
}

export interface MatchmakingQueueEntry {
  id?: string;
  user_id: string;
  topic_id?: string | null;
  title?: string | null;
  description?: string | null;
  stance: 'pro' | 'con';
  status: 'waiting' | 'matched';
  created_at?: string;
}

export interface UserProfile {
  user_id: string;
  username: string;
  display_name?: string;
  email?: string;
  is_official?: boolean;
  role?: string;
  elo_rating?: number;
  debate_wins?: number;
  debate_losses?: number;
  debate_draws?: number;
}

// Database schema typing for Supabase client
export interface Database {
  public: {
    Tables: {
      articles: {
        Row: Article;
        Insert: Omit<Article, 'id'> & { id?: string };
        Update: Partial<Article>;
      };
      notifications: {
        Row: Notification;
        Insert: Omit<Notification, 'id' | 'created_at' | 'read'> & { id?: string, created_at?: string, read?: boolean };
        Update: Partial<Notification>;
      };
      debate_rooms: {
        Row: DebateRoom;
        Insert: Omit<DebateRoom, 'id'> & { id?: string };
        Update: Partial<DebateRoom>;
      };
      debate_messages: {
        Row: DebateMessage;
        Insert: Omit<DebateMessage, 'id'> & { id?: number };
        Update: Partial<DebateMessage>;
      };
      matchmaking_queue: {
        Row: MatchmakingQueueEntry;
        Insert: Omit<MatchmakingQueueEntry, 'id'> & { id?: string };
        Update: Partial<MatchmakingQueueEntry>;
      };
      users: {
        Row: UserProfile;
        Insert: UserProfile;
        Update: Partial<UserProfile>;
      };
    };
  };
}
