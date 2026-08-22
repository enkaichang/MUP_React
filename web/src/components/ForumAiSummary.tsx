'use client';

import { useState, useRef } from 'react';
import Link from 'next/link';
import PostingTermsNotice from '@/components/PostingTermsNotice';

export default function ForumAiSummary() {
  const [keyword, setKeyword] = useState('');
  const [loading, setLoading] = useState(false);
  const [loadingText, setLoadingText] = useState('');
  const [step, setStep] = useState<'input' | 'preview' | 'result'>('input');
  
  const [newsData, setNewsData] = useState<{
    selected: any[];
    unselected: any[];
    counts: { g: number; b: number; c: number };
  } | null>(null);

  const [summary, setSummary] = useState('');
  const [generatedImage, setGeneratedImage] = useState('');
  const [isGeneratingImage, setIsGeneratingImage] = useState(false);
  const [publishTitle, setPublishTitle] = useState('');
  const [isPublishing, setIsPublishing] = useState(false);
  
  const editorRef = useRef<HTMLDivElement>(null);

  const handleSearch = async () => {
    if (!keyword.trim()) {
      alert("請輸入關鍵字");
      return;
    }
    
    setLoading(true);
    setLoadingText("正在平衡各方觀點，請稍候...");
    setStep('input'); // Reset to loading state
    
    try {
      // TODO: Replace with actual API call
      // const res = await fetch(`/api/forum/keywords-websites?keywords=${encodeURIComponent(keyword)}`);
      // const data = await res.json();
      
      // Simulating API response
      await new Promise(resolve => setTimeout(resolve, 1500));
      
      setNewsData({
        selected: [
          { title: '模擬新聞標題 1 (中立)', source: { name: '中央社 CNA' }, pos: 'c', date: '2026-08-01', link: '#' },
          { title: '模擬新聞標題 2 (偏綠)', source: { name: '自由時報' }, pos: 'g', date: '2026-08-01', link: '#' },
          { title: '模擬新聞標題 3 (偏藍)', source: { name: '聯合新聞網' }, pos: 'b', date: '2026-08-01', link: '#' },
        ],
        unselected: [],
        counts: { g: 1, b: 1, c: 1 }
      });
      
      setStep('preview');
    } catch (err) {
      alert("搜尋失敗");
    } finally {
      setLoading(false);
    }
  };

  const handleGenerateSummary = async () => {
    if (!newsData?.selected.length) {
      alert("請至少選擇一則新聞");
      return;
    }
    
    setLoading(true);
    setLoadingText("AI 正在撰寫分析報告...");
    setStep('preview'); // Keep in preview but show loading
    
    try {
      // TODO: Replace with actual AI generation API call
      // const response = await fetch('/api/forum/generate-summary', ...);
      
      await new Promise(resolve => setTimeout(resolve, 2000));
      
      setSummary('<h3>議題摘要</h3><p>根據多方報導，本議題的核心爭議在於...</p><ul><li>觀點A...</li><li>觀點B...</li></ul>');
      setPublishTitle(`【AI 時事分析】${keyword}`);
      
      if (editorRef.current) {
        editorRef.current.innerHTML = '<h3>議題摘要</h3><p>根據多方報導，本議題的核心爭議在於...</p><ul><li>觀點A...</li><li>觀點B...</li></ul>';
      }
      
      setStep('result');
    } catch (err) {
      alert("生成失敗");
    } finally {
      setLoading(false);
    }
  };

  const handleGenerateImage = async () => {
    setIsGeneratingImage(true);
    try {
      // TODO: Replace with actual AI Image generation API call
      await new Promise(resolve => setTimeout(resolve, 3000));
      setGeneratedImage('https://via.placeholder.com/800x400?text=AI+Generated+Image');
    } catch (err) {
      alert("圖片生成失敗");
    } finally {
      setIsGeneratingImage(false);
    }
  };

  const handlePublish = async () => {
    if (!publishTitle.trim()) {
      alert("請輸入文章標題");
      return;
    }
    
    const finalContent = editorRef.current?.innerHTML;
    if (!finalContent?.trim()) {
      alert("沒有內容可發布");
      return;
    }
    
    setIsPublishing(true);
    try {
      // TODO: Replace with actual publish API call
      await new Promise(resolve => setTimeout(resolve, 1000));
      alert("發布成功！");
      // window.location.href = '/forum';
    } catch (err) {
      alert("發布失敗");
    } finally {
      setIsPublishing(false);
    }
  };

  return (
    <div className="bg-white dark:bg-zinc-950 p-6 md:p-10 rounded-[32px] shadow-sm border border-gray-100 dark:border-zinc-800">
      <header className="mb-10">
        <div className="inline-block text-blue-600 dark:text-blue-400 text-xs font-bold tracking-widest uppercase mb-4 opacity-70">
          FORUM / TOPIC ANALYZER
        </div>
        <h1 className="text-3xl md:text-5xl font-bold text-gray-900 dark:text-white mb-4">
          發表<span className="text-blue-500"> 新話題</span>
        </h1>
        <p className="text-gray-500 dark:text-gray-400 text-sm md:text-base leading-relaxed">
          輸入關鍵字，系統將平衡各方媒體立場，為您提供理性的時事分析報告。
        </p>
      </header>

      <div className="space-y-8">
        {/* Search Input */}
        <div className="flex flex-col space-y-2">
          <label className="text-sm font-bold text-gray-500 dark:text-gray-400 uppercase tracking-widest">議題關鍵字</label>
          <input 
            type="text" 
            value={keyword}
            onChange={(e) => setKeyword(e.target.value)}
            placeholder="例如：總預算、能源政策..."
            className="w-full text-lg border-b-2 border-gray-200 dark:border-zinc-800 focus:border-blue-500 dark:focus:border-blue-400 outline-none py-2 bg-transparent transition-all text-gray-900 dark:text-white placeholder:text-gray-300 dark:placeholder:text-zinc-700"
            disabled={loading}
          />
        </div>

        <button 
          onClick={handleSearch}
          disabled={loading || !keyword.trim()}
          className="w-full bg-primary hover:bg-secondary text-white font-bold py-3 md:py-4 rounded-full transition-all shadow-md shadow-primary/20 disabled:opacity-50"
        >
          搜尋並過濾媒體
        </button>

        {/* Loading State */}
        {loading && (
          <div className="text-center py-8">
            <div className="inline-block animate-spin rounded-full h-8 w-8 border-4 border-blue-500 border-t-transparent"></div>
            <p className="text-sm font-bold text-gray-500 dark:text-gray-400 mt-4 tracking-widest uppercase">{loadingText}</p>
          </div>
        )}

        {/* Preview News State */}
        {step !== 'input' && newsData && (
          <div className="space-y-6 animate-in fade-in duration-500">
            <h3 className="font-bold text-gray-700 dark:text-gray-300 flex justify-between items-center text-sm uppercase tracking-widest border-b border-gray-100 dark:border-zinc-800 pb-2">
              <span>媒體採樣預覽 (立場平衡)</span>
              <span className="text-xs text-gray-400 dark:text-gray-500">
                綠:{newsData.counts.g} 藍:{newsData.counts.b} 中:{newsData.counts.c}
              </span>
            </h3>
            
            <div className="space-y-3 max-h-80 overflow-y-auto pr-2 custom-scrollbar">
              {newsData.selected.map((item, idx) => (
                <div key={idx} className={`p-4 bg-gray-50 dark:bg-zinc-900 border-l-4 rounded-r-xl border-y border-r border-gray-100 dark:border-zinc-800 transition-colors ${item.pos === 'g' ? 'border-l-emerald-500' : item.pos === 'b' ? 'border-l-blue-500' : 'border-l-gray-400'}`}>
                  <div className="flex justify-between items-start">
                    <div>
                      <div className="text-xs font-bold text-gray-500 dark:text-gray-400 mb-1">{item.source.name} • {item.date}</div>
                      <a href={item.link} target="_blank" rel="noopener noreferrer" className="font-bold text-gray-800 dark:text-gray-200 hover:text-blue-600 dark:hover:text-blue-400 line-clamp-2">
                        {item.title}
                      </a>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {step === 'preview' && !loading && (
              <button 
                onClick={handleGenerateSummary}
                className="w-full bg-zinc-800 dark:bg-zinc-800 hover:bg-zinc-900 dark:hover:bg-zinc-700 text-white font-bold py-3 md:py-4 rounded-full transition-all shadow-md"
              >
                產生時事分析
              </button>
            )}
          </div>
        )}

        {/* Result Area */}
        {step === 'result' && !loading && (
          <div className="space-y-8 pt-8 border-t border-gray-100 dark:border-zinc-800 animate-in fade-in slide-in-from-bottom-4 duration-500">
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-end gap-2 mb-4">
              <h3 className="font-black text-2xl text-blue-600 dark:text-blue-400">AI 分析報告</h3>
              <span className="text-xs font-bold text-gray-500 dark:text-gray-400 bg-gray-100 dark:bg-zinc-900 px-3 py-1.5 rounded-full uppercase tracking-wider">
                可直接點擊內容進行編輯
              </span>
            </div>

            <div 
              ref={editorRef}
              contentEditable={true}
              suppressContentEditableWarning={true}
              className="prose dark:prose-invert max-w-none text-gray-800 dark:text-gray-200 bg-gray-50 dark:bg-zinc-900/50 p-6 rounded-2xl border border-gray-200 dark:border-zinc-800 focus:outline-none focus:ring-2 focus:ring-blue-500/50 transition-shadow min-h-[200px]"
            />

            {/* Image Generation */}
            <div className="p-6 bg-white dark:bg-zinc-900 border border-gray-200 dark:border-zinc-800 rounded-3xl space-y-4">
              <h4 className="font-black text-blue-600 dark:text-blue-400 flex items-center gap-2">
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" /></svg>
                AI 配圖生成
              </h4>

              {generatedImage && (
                <div className="flex flex-col items-center">
                  <div className="relative w-full overflow-hidden rounded-2xl shadow-md bg-gray-100 dark:bg-zinc-800 flex items-center justify-center">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={generatedImage} alt="AI Generated" className="w-full h-auto object-cover" />
                  </div>
                  <p className="text-xs font-bold text-purple-500 mt-3 uppercase tracking-widest">圖片已生成，將隨文章發布</p>
                </div>
              )}

              <button 
                onClick={handleGenerateImage}
                disabled={isGeneratingImage}
                className="w-full bg-primary hover:bg-secondary text-white font-bold py-3 rounded-full transition-all shadow-md shadow-primary/20 disabled:opacity-50 flex items-center justify-center gap-2"
              >
                {isGeneratingImage ? (
                  <><div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></div> 繪製中...</>
                ) : (
                  <><svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19.428 15.428a2 2 0 00-1.022-.547l-2.387-.477a6 6 0 00-3.86.517l-.318.158a6 6 0 01-3.86.517L6.05 15.21a2 2 0 00-1.806.547M8 4h8l-1 1v5.172a2 2 0 00.586 1.414l5 5c1.26 1.26.367 3.414-1.415 3.414H4.828c-1.782 0-2.674-2.154-1.414-3.414l5-5A2 2 0 009 10.172V5L8 4z" /></svg> 為此議題生成封面圖</>
                )}
              </button>
            </div>

            {/* Publish Section */}
            <div className="p-6 bg-blue-50/50 dark:bg-blue-900/10 border border-blue-100 dark:border-blue-900/30 rounded-3xl space-y-4">
              <h4 className="font-black text-blue-600 dark:text-blue-400">發布至論壇</h4>
              <div className="flex flex-col space-y-2 mb-4">
                <label className="text-xs font-bold text-gray-500 dark:text-gray-400 uppercase tracking-widest">文章標題</label>
                <input 
                  type="text" 
                  value={publishTitle}
                  onChange={e => setPublishTitle(e.target.value)}
                  className="w-full border border-gray-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 rounded-xl px-4 py-3 focus:border-blue-500 dark:focus:border-blue-400 outline-none text-sm text-gray-900 dark:text-white"
                  placeholder="請輸入文章標題" 
                />
              </div>
              <PostingTermsNotice variant="compact" />
              <div className="flex flex-col sm:flex-row justify-between items-center gap-4">
                <span className="text-xs font-bold text-gray-400 dark:text-gray-500 uppercase tracking-widest">將以此內容建立新文章</span>
                <button 
                  onClick={handlePublish}
                  disabled={isPublishing}
                  className="w-full sm:w-auto bg-primary hover:bg-secondary text-white px-8 py-3 rounded-full font-bold transition-all shadow-md shadow-primary/20 disabled:opacity-50"
                >
                  {isPublishing ? '發布中...' : '確認發布'}
                </button>
              </div>
            </div>

            <button 
              onClick={() => {
                setStep('input');
                setKeyword('');
                setSummary('');
                setGeneratedImage('');
                setNewsData(null);
              }}
              className="text-xs font-bold text-gray-400 hover:text-blue-600 dark:hover:text-blue-400 uppercase tracking-widest mt-4 flex items-center gap-1 mx-auto"
            >
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" /></svg>
              重新分析
            </button>
          </div>
        )}
      </div>

      <footer className="mt-12 text-center pt-8 border-t border-gray-100 dark:border-zinc-800">
        <p className="text-xs font-bold text-gray-400 dark:text-gray-500 uppercase tracking-widest">
          * 本系統自動選取不同立場媒體，致力於消除資訊差異。
        </p>
        <div className="mt-4 flex justify-center items-center gap-4">
          <Link href="/about" className="text-xs font-bold text-gray-400 hover:text-blue-600 dark:hover:text-blue-400 uppercase tracking-widest transition-colors">網站由來</Link>
          <span className="text-xs text-gray-300 dark:text-zinc-700">•</span>
          <Link href="/privacy-policy" className="text-xs font-bold text-gray-400 hover:text-blue-600 dark:hover:text-blue-400 uppercase tracking-widest transition-colors">隱私權聲明</Link>
        </div>
      </footer>
    </div>
  );
}
