'use client';

import Link from 'next/link';
import { use } from 'react';
import { 
  Users, Clock, CheckCircle2, ThumbsUp, MessageCircle, 
  XCircle, Plus 
} from 'lucide-react';

export default function AsyncDebatePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);

  // In a real app, you would fetch the debate data using the ID
  // For now, we use the static mock content
  return (
    <div className="flex-grow w-full max-w-7xl mx-auto px-6 md:px-12 py-16">
      <Link href="/debate" className="inline-block mb-8 text-sm font-bold text-muted-foreground hover:text-primary transition-colors">
        &larr; 返回大廳
      </Link>
      {/* Debate Hero Header */}
      <div className="mb-16">
        <div className="flex items-center gap-3 mb-6">
          <div className="px-3 py-1 bg-primary/10 text-primary text-[10px] font-bold uppercase tracking-widest rounded-full border border-primary/20">
            非同步辯論
          </div>
          <span className="text-[10px] text-muted-foreground font-bold uppercase tracking-[0.3em]">/ ASYNC SESSION</span>
        </div>
        
        <h1 className="text-4xl md:text-6xl font-bold tracking-tighter leading-tight font-display mb-8">
          數位貨幣是否應完全取代<span className="text-primary">實體法幣</span>？
        </h1>

        {/* Voting Progress Bar */}
        <div className="w-full h-12 bg-card-bg rounded-2xl border border-gray-200 overflow-hidden relative flex mb-6">
          <div className="h-full bg-success/20 w-[65%] flex items-center px-6 transition-all duration-1000">
            <span className="text-success font-bold">支持 (65%)</span>
          </div>
          <div className="h-full bg-error/20 w-[35%] flex items-center justify-end px-6 transition-all duration-1000">
            <span className="text-error font-bold">反對 (35%)</span>
          </div>
          <div className="absolute top-0 left-[65%] w-px h-full bg-border z-10"></div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 text-sm text-muted-foreground">
          <div className="flex items-center gap-6">
            <span className="flex items-center gap-2"><Users className="text-primary w-4 h-4" /> 2,842 位參與者</span>
            <span className="flex items-center gap-2"><Clock className="text-primary w-4 h-4" /> 剩餘 3天 14小時</span>
          </div>
          <div className="flex gap-2">
            <button className="px-6 py-2 bg-success text-white rounded-xl font-bold hover:scale-105 transition-transform">投下支持票</button>
            <button className="px-6 py-2 bg-error text-white rounded-xl font-bold hover:scale-105 transition-transform">投下反對票</button>
          </div>
        </div>
      </div>

      {/* Debate Arena */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        {/* Pro Section */}
        <section className="space-y-6">
          <div className="flex items-center justify-between mb-2">
            <h2 className="text-2xl font-bold font-display flex items-center gap-2">
              <CheckCircle2 className="text-success w-6 h-6" />
              支持觀點
            </h2>
            <span className="text-xs text-muted-foreground font-medium">124 則論述</span>
          </div>

          <article className="bg-white border border-gray-200 rounded-[2rem] p-8 space-y-4 hover:border-success/30 transition-colors group">
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-full bg-gray-100 flex items-center justify-center text-sm">🧬</div>
              <div>
                <p className="text-sm font-bold">AlgoMaster</p>
                <p className="text-[10px] text-muted-foreground">數位經濟學家</p>
              </div>
            </div>
            <h3 className="text-xl font-semibold leading-snug group-hover:text-success transition-colors">
              數位貨幣能大幅降低交易摩擦成本，並實現可編程的自動化稅收。
            </h3>
            <p className="text-muted-foreground text-sm leading-relaxed">
              目前的實體法幣在跨境清算中存在極高延遲。透過區塊鏈技術，我們可以將貨幣政策直接嵌入代碼，提升國家治理效率...
            </p>
            <div className="pt-4 flex items-center justify-between border-t border-gray-200">
              <div className="flex gap-4">
                <button className="flex items-center gap-1.5 text-xs text-muted-foreground hover:text-success transition-colors">
                  <ThumbsUp className="w-4 h-4" /> 842
                </button>
                <button className="flex items-center gap-1.5 text-xs text-muted-foreground hover:text-primary transition-colors">
                  <MessageCircle className="w-4 h-4" /> 24
                </button>
              </div>
              <Link href="#" className="text-xs font-bold text-success">閱讀全文 &rarr;</Link>
            </div>
          </article>

          <article className="bg-white border border-gray-200 rounded-[2rem] p-8 space-y-4 hover:border-success/30 transition-colors group">
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-full bg-gray-100 flex items-center justify-center text-sm">🧩</div>
              <div>
                <p className="text-sm font-bold">LogicalNode</p>
                <p className="text-[10px] text-muted-foreground">系統架構師</p>
              </div>
            </div>
            <h3 className="text-xl font-semibold leading-snug group-hover:text-success transition-colors">
              追蹤非法洗錢的最佳利器：數位足跡的透明化。
            </h3>
            <p className="text-muted-foreground text-sm leading-relaxed">
              現金是地下經濟的溫床。數位貨幣的帳本公開特性將使大規模賄賂與非法金流無所遁形，這是數學對正義的貢獻...
            </p>
            <div className="pt-4 flex items-center justify-between border-t border-gray-200">
              <div className="flex gap-4">
                <button className="flex items-center gap-1.5 text-xs text-muted-foreground hover:text-success transition-colors">
                  <ThumbsUp className="w-4 h-4" /> 521
                </button>
                <button className="flex items-center gap-1.5 text-xs text-muted-foreground hover:text-primary transition-colors">
                  <MessageCircle className="w-4 h-4" /> 15
                </button>
              </div>
              <Link href="#" className="text-xs font-bold text-success">閱讀全文 &rarr;</Link>
            </div>
          </article>
        </section>

        {/* Con Section */}
        <section className="space-y-6">
          <div className="flex items-center justify-between mb-2">
            <h2 className="text-2xl font-bold font-display flex items-center gap-2">
              <XCircle className="text-error w-6 h-6" />
              反對觀點
            </h2>
            <span className="text-xs text-muted-foreground font-medium">86 則論述</span>
          </div>

          <article className="bg-white border border-gray-200 rounded-[2rem] p-8 space-y-4 hover:border-error/30 transition-colors group">
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-full bg-gray-100 flex items-center justify-center text-sm">👤</div>
              <div>
                <p className="text-sm font-bold">PrivacyShield</p>
                <p className="text-[10px] text-muted-foreground">人權觀察員</p>
              </div>
            </div>
            <h3 className="text-xl font-semibold leading-snug group-hover:text-error transition-colors">
              數位貨幣將導致「金融全景監獄」，隱私權將蕩然無存。
            </h3>
            <p className="text-muted-foreground text-sm leading-relaxed">
              一旦所有交易都數位化，政府或大型機構將能完全監測個人的消費行為。現金代表的是交易的匿名權，這是自由的底線...
            </p>
            <div className="pt-4 flex items-center justify-between border-t border-gray-200">
              <div className="flex gap-4">
                <button className="flex items-center gap-1.5 text-xs text-muted-foreground hover:text-error transition-colors">
                  <ThumbsUp className="w-4 h-4" /> 1,204
                </button>
                <button className="flex items-center gap-1.5 text-xs text-muted-foreground hover:text-primary transition-colors">
                  <MessageCircle className="w-4 h-4" /> 68
                </button>
              </div>
              <Link href="#" className="text-xs font-bold text-error">閱讀全文 &rarr;</Link>
            </div>
          </article>

          <article className="bg-white border border-gray-200 rounded-[2rem] p-8 space-y-4 hover:border-error/30 transition-colors group">
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-full bg-gray-100 flex items-center justify-center text-sm">⛈️</div>
              <div>
                <p className="text-sm font-bold">CyberSkeptic</p>
                <p className="text-[10px] text-muted-foreground">網路安全專家</p>
              </div>
            </div>
            <h3 className="text-xl font-semibold leading-snug group-hover:text-error transition-colors">
              系統性風險：當斷網或斷電發生時，數位貨幣將毫無價值。
            </h3>
            <p className="text-muted-foreground text-sm leading-relaxed">
              依賴脆弱的數位基礎建設是極大的戰略錯誤。在極端環境下，實體貨幣是唯一的通用媒介，放棄它等於放棄社會韌性...
            </p>
            <div className="pt-4 flex items-center justify-between border-t border-gray-200">
              <div className="flex gap-4">
                <button className="flex items-center gap-1.5 text-xs text-muted-foreground hover:text-error transition-colors">
                  <ThumbsUp className="w-4 h-4" /> 442
                </button>
                <button className="flex items-center gap-1.5 text-xs text-muted-foreground hover:text-primary transition-colors">
                  <MessageCircle className="w-4 h-4" /> 31
                </button>
              </div>
              <Link href="#" className="text-xs font-bold text-error">閱讀全文 &rarr;</Link>
            </div>
          </article>
        </section>
      </div>

      {/* Floating Action Button for Mobile */}
      <div className="fixed bottom-8 right-8 z-[60] lg:hidden">
        <button className="w-16 h-16 bg-primary text-white rounded-full shadow-2xl flex items-center justify-center hover:scale-110 active:scale-95 transition-all">
          <Plus className="text-3xl w-8 h-8" />
        </button>
      </div>
    </div>
  );
}
