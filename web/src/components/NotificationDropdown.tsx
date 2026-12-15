'use client'

import { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import { Bell, Check } from 'lucide-react';
import { getNotifications, getUnreadCount, markAsRead, markAllAsRead } from '@/app/actions/notification';
import { Notification } from '@/types/supabase';
import { createClient } from '@/utils/supabase/client';
import { formatDistanceToNow } from 'date-fns';
import { zhTW } from 'date-fns/locale';
import { motion, AnimatePresence } from 'framer-motion';
import { sanitizeUrl } from '@/utils/url';

interface NotificationDropdownProps {
  isAuthenticated?: boolean;
  userId?: string;
}

export function NotificationDropdown({ isAuthenticated, userId }: NotificationDropdownProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };
    const handleEsc = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, []);

  useEffect(() => {
    const authed = isAuthenticated ?? Boolean(userId);
    if (!authed) return;

    const supabase = createClient();
    let channel: ReturnType<typeof supabase.channel> | undefined;

    const fetchData = async () => {
      const [notifs, count] = await Promise.all([
        getNotifications(10),
        getUnreadCount()
      ]);
      setNotifications(notifs);
      setUnreadCount(count);
    };

    const setupRealtime = async () => {
      let activeUserId = userId;
      if (!activeUserId) {
        const { data: { user } } = await supabase.auth.getUser();
        activeUserId = user?.id;
      }
      if (!activeUserId) return;

      channel = supabase.channel(`notifications_${activeUserId}`)
        .on('postgres_changes', { 
            event: 'INSERT', 
            schema: 'public', 
            table: 'notifications', 
            filter: `user_id=eq.${activeUserId}` 
        }, (payload) => {
            const incoming = payload.new as Notification;
            setNotifications(prev => {
              if (prev.find(n => n.id === incoming.id)) return prev;
              return [incoming, ...prev].slice(0, 10);
            });
            setUnreadCount(prev => prev + 1);
        })
        .subscribe();
    };
    
    void fetchData();
    void setupRealtime();

    return () => {
      if (channel) void supabase.removeChannel(channel);
    };
  }, [isAuthenticated, userId]);

  const handleMarkAsRead = async (id: string, e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const success = await markAsRead(id);
    if (success) {
      setNotifications(prev => 
        prev.map(n => n.id === id ? { ...n, read: true } : n)
      );
      setUnreadCount(prev => Math.max(0, prev - 1));
    }
  };

  const handleMarkAllAsRead = async () => {
    const success = await markAllAsRead();
    if (success) {
      setNotifications(prev => prev.map(n => ({ ...n, read: true })));
      setUnreadCount(0);
    }
  };

  return (
    <div className="relative" ref={dropdownRef}>
      <button 
        onClick={() => setIsOpen(!isOpen)}
        aria-label="通知"
        aria-expanded={isOpen}
        aria-haspopup="true"
        className="relative min-w-[44px] min-h-[44px] inline-flex items-center justify-center p-2 text-gray-600 dark:text-gray-300 hover:text-gray-900 dark:hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-full"
      >
        <Bell className="w-6 h-6" />
        {unreadCount > 0 && (
          <span className="absolute top-1 right-1 inline-flex items-center justify-center px-2 py-1 text-xs font-bold leading-none text-white transform translate-x-1/4 -translate-y-1/4 bg-red-600 rounded-full">
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>

      <AnimatePresence>
        {isOpen && (
          <motion.div 
            initial={{ opacity: 0, scale: 0.95, y: -10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: -10 }}
            transition={{ type: "spring", stiffness: 400, damping: 30 }}
            className="fixed left-4 right-4 top-[76px] sm:absolute sm:left-auto sm:right-0 sm:top-auto sm:mt-2 sm:w-80 max-h-[calc(100dvh-96px)] flex flex-col bg-white dark:bg-[#111111] border border-gray-200 dark:border-gray-800 rounded-lg shadow-xl z-50 origin-top-right overflow-hidden"
          >
            <div className="flex items-center justify-between px-4 py-2 border-b border-gray-100 dark:border-gray-800 shrink-0">
              <h3 className="font-semibold text-gray-800 dark:text-gray-200">通知</h3>
              {unreadCount > 0 && (
                <button 
                  onClick={handleMarkAllAsRead}
                  className="min-h-[44px] px-2 inline-flex items-center text-xs text-blue-600 dark:text-blue-400 hover:text-blue-800 dark:hover:text-blue-300"
                >
                  全部標為已讀
                </button>
              )}
            </div>
            <div className="flex-1 overflow-y-auto sm:max-h-96">
              {notifications.length === 0 ? (
                <div className="px-4 py-6 text-center text-sm text-gray-500 dark:text-gray-400">
                  沒有新通知
                </div>
              ) : (
                <ul className="divide-y divide-gray-100 dark:divide-gray-800">
                  {notifications.map((notif) => {
                    const safeLink = sanitizeUrl(notif.link, '');
                    const content = (
                      <>
                        <p className={`text-sm break-words ${!notif.read ? 'font-semibold text-gray-900 dark:text-gray-100' : 'text-gray-800 dark:text-gray-300'}`}>
                          {notif.title}
                        </p>
                        {notif.body && (
                          <p className="text-xs text-gray-500 dark:text-gray-400 mt-1 line-clamp-2 break-words">
                            {notif.body}
                          </p>
                        )}
                        <p className="text-[10px] text-gray-500 dark:text-gray-400 mt-2">
                          {formatDistanceToNow(new Date(notif.created_at), { addSuffix: true, locale: zhTW })}
                        </p>
                      </>
                    );

                    return (
                    <li 
                      key={notif.id} 
                      className={`p-4 hover:bg-gray-50 dark:hover:bg-gray-800/50 transition-colors ${!notif.read ? 'bg-blue-50/50 dark:bg-blue-900/20' : ''}`}
                    >
                      <div className="flex justify-between items-start gap-2">
                        {safeLink ? (
                          <Link href={safeLink} onClick={() => setIsOpen(false)} className="block flex-1 min-w-0">
                            {content}
                          </Link>
                        ) : (
                          <div className="block flex-1 min-w-0">
                            {content}
                          </div>
                        )}
                        {!notif.read && (
                          <button
                            onClick={(e) => handleMarkAsRead(notif.id, e)}
                            className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center shrink-0 text-blue-600 dark:text-blue-400 hover:bg-blue-100 dark:hover:bg-blue-900/30 rounded-full transition-colors"
                            title="標為已讀"
                            aria-label="標為已讀"
                          >
                            <Check className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
