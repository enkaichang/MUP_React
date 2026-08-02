'use client';

import { useState, useRef, useEffect } from 'react';
import Link from 'next/link';
import { createArticle } from '@/app/actions/article';

interface ForumEditorProps {
  initialData?: any;
  isEdit?: boolean;
}

export default function ForumEditor({ initialData = null, isEdit = false }: ForumEditorProps) {
  const [currentStep, setCurrentStep] = useState(1);
  const totalSteps = 4;
  
  const [title, setTitle] = useState(initialData?.title || '');
  const [tags, setTags] = useState<string[]>(initialData?.hashtags || []);
  const [customTag, setCustomTag] = useState('');
  
  const [content, setContent] = useState(initialData?.content || '');
  
  const [enableNews, setEnableNews] = useState(initialData?.news_quote && initialData.news_quote.length > 0);
  const [newsQuotes, setNewsQuotes] = useState<any[]>(initialData?.news_quote || []);
  
  const [enablePoll, setEnablePoll] = useState(!!initialData?.poll);
  const [pollQuestion, setPollQuestion] = useState(initialData?.poll?.question || '');
  const [pollOptions, setPollOptions] = useState<string[]>(initialData?.poll?.options || ['']);
  
  const [isSubmitting, setIsSubmitting] = useState(false);
  const editorRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (editorRef.current && content && !editorRef.current.innerHTML) {
      editorRef.current.innerHTML = content;
    }
  }, [content]);

  const handleNext = () => {
    if (currentStep < totalSteps) setCurrentStep(currentStep + 1);
  };

  const handlePrev = () => {
    if (currentStep > 1) setCurrentStep(currentStep - 1);
  };

  const execCmd = (command: string, value: string | null = null) => {
    document.execCommand(command, false, value || undefined);
    editorRef.current?.focus();
  };

  const toggleTag = (tag: string) => {
    if (tags.includes(tag)) {
      setTags(tags.filter(t => t !== tag));
    } else {
      setTags([...tags, tag]);
    }
  };

  const addCustomTag = () => {
    if (customTag.trim() && !tags.includes(customTag.trim())) {
      setTags([...tags, customTag.trim()]);
      setCustomTag('');
    }
  };

  const addNewsQuote = () => {
    setNewsQuotes([...newsQuotes, { title: '', source: '', url: '', snippet: '' }]);
  };

  const updateNewsQuote = (index: number, field: string, value: string) => {
    const newQuotes = [...newsQuotes];
    newQuotes[index] = { ...newQuotes[index], [field]: value };
    setNewsQuotes(newQuotes);
  };

  const removeNewsQuote = (index: number) => {
    setNewsQuotes(newsQuotes.filter((_, i) => i !== index));
  };

  const addPollOption = () => {
    setPollOptions([...pollOptions, '']);
  };

  const updatePollOption = (index: number, value: string) => {
    const newOptions = [...pollOptions];
    newOptions[index] = value;
    setPollOptions(newOptions);
  };

  const removePollOption = (index: number) => {
    if (pollOptions.length <= 2) {
      alert("投票最少需要兩個選項！");
      return;
    }
    setPollOptions(pollOptions.filter((_, i) => i !== index));
  };

  const handleSubmit = async () => {
    if (!title || !editorRef.current?.innerHTML.trim()) {
      alert("請填寫標題與內容！");
      return;
    }
    
    setIsSubmitting(true);
    
    try {
      const pollData = enablePoll ? { options: pollOptions.map((opt, i) => ({ id: i, text: opt, votes: [] })) } : null;
      const res = await createArticle(title, content, tags, pollData as any, enableNews ? newsQuotes : []);
      if (res.error) {
        alert('儲存失敗: ' + res.error);
      } else {
        alert('文章發布成功！');
        window.location.href = '/forum';
      }
    } catch (e) {
      alert('儲存失敗');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="pt-20 md:pt-36 pb-32 md:pb-20 px-4 md:px-6 max-w-7xl mx-auto min-h-screen flex flex-col md:flex-row gap-8 bg-gray-50 dark:bg-black font-sans">
      {/* Mobile Stepper */}
      <div className="md:hidden flex justify-between items-center p-4 bg-white dark:bg-zinc-900 border border-gray-200 dark:border-zinc-800 rounded-2xl mb-4">
        {[1, 2, 3, 4].map((step, idx) => (
          <div key={step} className={`flex flex-col items-center gap-1 text-xs ${currentStep === step ? 'text-blue-600 dark:text-blue-400' : 'text-gray-400'}`}>
            <div className={`w-6 h-6 rounded-full border-2 flex items-center justify-center font-bold ${currentStep === step ? 'bg-blue-600 border-blue-600 text-white' : 'border-gray-300 dark:border-zinc-700'}`}>
              {step}
            </div>
            <span>{['基礎', '內容', '資料', '發布'][step - 1]}</span>
          </div>
        ))}
      </div>

      {/* Desktop Sidebar */}
      <aside className="hidden md:block w-64 flex-shrink-0">
        <div className="sticky top-36 space-y-4">
          <div className="font-bold text-xl text-blue-600 dark:text-blue-400 mb-6">{isEdit ? '編輯文章' : '發布新文章'}</div>
          <nav className="flex flex-col gap-2">
            {[1, 2, 3, 4].map((step) => (
              <div
                key={step}
                onClick={() => setCurrentStep(step)}
                className={`flex items-center gap-3 p-3 rounded-xl cursor-pointer transition-all ${currentStep === step ? 'bg-blue-50 dark:bg-blue-900/20 text-blue-600 dark:text-blue-400 font-semibold' : 'text-gray-500 hover:bg-gray-100 dark:hover:bg-zinc-900'}`}
              >
                <div className={`w-8 h-8 rounded-full border-2 flex items-center justify-center flex-shrink-0 font-bold text-sm transition-colors ${currentStep === step ? 'bg-blue-600 border-blue-600 text-white' : 'border-gray-300 dark:border-zinc-700'}`}>
                  {step}
                </div>
                <span>{['基礎設定', '背景敘述', '佐證資料', '預覽與發布'][step - 1]}</span>
              </div>
            ))}
          </nav>
        </div>
      </aside>

      {/* Main Content Form */}
      <div className="flex-grow max-w-3xl mx-auto w-full">
        {/* Step 1: Basics */}
        {currentStep === 1 && (
          <section className="animate-in fade-in slide-in-from-bottom-4 duration-500">
            <div className="mb-8">
              <h2 className="text-3xl font-black text-blue-600 dark:text-blue-400 mb-2">定義範圍</h2>
              <p className="text-gray-500 dark:text-gray-400 leading-relaxed">請提供一個清晰且客觀的標題，具體說明公共政策或社會議題。</p>
            </div>
            
            <div className="space-y-6">
              <div className="bg-white dark:bg-zinc-900 p-6 border border-gray-200 dark:border-zinc-800 rounded-3xl shadow-sm">
                <label className="block text-xs font-bold text-gray-400 uppercase tracking-wider mb-2">議題標題</label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="例如：第四區城市森林化計畫"
                  className="w-full px-4 py-3 border border-gray-300 dark:border-zinc-700 rounded-xl bg-transparent focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all text-gray-900 dark:text-white"
                />
              </div>

              <div className="bg-white dark:bg-zinc-900 p-6 border border-gray-200 dark:border-zinc-800 rounded-3xl shadow-sm">
                <div className="flex items-center gap-2 mb-4">
                  <svg className="w-5 h-5 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 7h.01M7 3h5c.512 0 1.024.195 1.414.586l7 7a2 2 0 010 2.828l-7 7a2 2 0 01-2.828 0l-7-7A1.994 1.994 0 013 12V7a4 4 0 014-4z" /></svg>
                  <span className="text-xs font-bold text-gray-400 uppercase tracking-wider">選擇話題分類</span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {['社會議題', '財經', '其他'].map(tag => (
                    <button
                      key={tag}
                      onClick={() => toggleTag(tag)}
                      className={`px-4 py-1.5 rounded-full text-sm font-medium border transition-colors ${tags.includes(tag) ? 'bg-blue-600 text-white border-blue-600 shadow-md shadow-blue-500/20' : 'bg-gray-50 dark:bg-zinc-800 text-gray-600 dark:text-gray-300 border-gray-200 dark:border-zinc-700 hover:border-blue-500 hover:text-blue-500'}`}
                    >
                      {tag}
                    </button>
                  ))}
                  
                  <div className="flex items-center ml-2">
                    <input
                      type="text"
                      value={customTag}
                      onChange={(e) => setCustomTag(e.target.value)}
                      onKeyDown={(e) => e.key === 'Enter' && addCustomTag()}
                      placeholder="自訂標籤..."
                      className="bg-gray-100 dark:bg-zinc-800 border border-gray-200 dark:border-zinc-700 rounded-full px-4 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 w-32 text-gray-900 dark:text-white"
                    />
                    <button onClick={addCustomTag} className="ml-2 text-gray-400 hover:text-blue-500">
                      <svg className="w-6 h-6" fill="currentColor" viewBox="0 0 20 20"><path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm1-11a1 1 0 10-2 0v2H7a1 1 0 100 2h2v2a1 1 0 102 0v-2h2a1 1 0 100-2h-2V7z" clipRule="evenodd" /></svg>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </section>
        )}

        {/* Step 2: Content */}
        {currentStep === 2 && (
          <section className="animate-in fade-in slide-in-from-bottom-4 duration-500">
            <div className="mb-8">
              <h2 className="text-3xl font-black text-blue-600 dark:text-blue-400 mb-2">背景敘述</h2>
              <p className="text-gray-500 dark:text-gray-400 leading-relaxed">說明脈絡、現狀，以及為何此議題需要大眾共同關注。</p>
            </div>
            
            <div className="bg-white dark:bg-zinc-900 border border-gray-200 dark:border-zinc-800 rounded-3xl shadow-sm overflow-hidden flex flex-col min-h-[500px]">
              <div className="flex flex-wrap items-center gap-1 sm:gap-2 p-2 sm:p-3 border-b border-gray-200 dark:border-zinc-800 bg-gray-50 dark:bg-zinc-950">
                <button type="button" onClick={() => execCmd('bold')} className="p-2 rounded-lg text-gray-500 hover:bg-gray-200 dark:hover:bg-zinc-800 transition-colors"><svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" /></svg></button>
                <button type="button" onClick={() => execCmd('formatBlock', 'H2')} className="p-2 rounded-lg text-gray-500 hover:bg-gray-200 dark:hover:bg-zinc-800 transition-colors"><svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 4h13M3 8h9m-9 4h6m4 0l4-4m0 0l4 4m-4-4v12" /></svg></button>
                <div className="w-px h-6 bg-gray-300 dark:bg-zinc-700 mx-1"></div>
                <button type="button" onClick={() => execCmd('insertUnorderedList')} className="p-2 rounded-lg text-gray-500 hover:bg-gray-200 dark:hover:bg-zinc-800 transition-colors"><svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 10h16M4 14h16M4 18h16" /></svg></button>
                <button type="button" onClick={() => execCmd('insertOrderedList')} className="p-2 rounded-lg text-gray-500 hover:bg-gray-200 dark:hover:bg-zinc-800 transition-colors"><svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" /></svg></button>
                <div className="w-px h-6 bg-gray-300 dark:bg-zinc-700 mx-1"></div>
                <button type="button" className="p-2 rounded-lg text-gray-500 hover:bg-gray-200 dark:hover:bg-zinc-800 transition-colors"><svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" /></svg></button>
                <button type="button" className="p-2 rounded-lg text-gray-500 hover:bg-gray-200 dark:hover:bg-zinc-800 transition-colors"><svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13.828 10.172a4 4 0 00-5.656 0l-4 4a4 4 0 105.656 5.656l1.102-1.101m-.758-4.899a4 4 0 005.656 0l4-4a4 4 0 00-5.656-5.656l-1.1 1.1" /></svg></button>
              </div>
              <div 
                ref={editorRef}
                className="flex-1 p-6 text-gray-900 dark:text-white focus:outline-none focus:ring-0 prose dark:prose-invert max-w-none"
                contentEditable
                suppressContentEditableWarning
                onBlur={(e) => setContent(e.currentTarget.innerHTML)}
                data-placeholder="在這裡開始書寫你的見解..."
              />
            </div>
          </section>
        )}

        {/* Step 3: Data */}
        {currentStep === 3 && (
          <section className="animate-in fade-in slide-in-from-bottom-4 duration-500">
            <div className="mb-8">
              <h2 className="text-3xl font-black text-blue-600 dark:text-blue-400 mb-2">佐證資料</h2>
              <p className="text-gray-500 dark:text-gray-400 leading-relaxed">添加數據圖表或外部新聞來源，為辯論建立高品質的資訊基礎。</p>
            </div>
            
            <div className="bg-white dark:bg-zinc-900 p-6 border border-gray-200 dark:border-zinc-800 rounded-3xl shadow-sm">
              <div className="flex items-center justify-between mb-4 cursor-pointer" onClick={() => setEnableNews(!enableNews)}>
                <div className="flex items-center gap-2">
                  <svg className="w-5 h-5 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 20H5a2 2 0 01-2-2V6a2 2 0 012-2h10a2 2 0 012 2v1m2 13a2 2 0 01-2-2V7m2 13a2 2 0 002-2V9a2 2 0 00-2-2h-2m-4-3H9M7 16h6M7 8h6v4H7V8z" /></svg>
                  <span className="text-xs font-bold text-gray-400 uppercase tracking-wider">引用外部新聞 (選填)</span>
                </div>
                <div className={`w-12 h-6 rounded-full transition-colors p-1 flex items-center ${enableNews ? 'bg-blue-600' : 'bg-gray-300 dark:bg-zinc-700'}`}>
                  <div className={`w-4 h-4 rounded-full bg-white transition-transform ${enableNews ? 'translate-x-6' : ''}`}></div>
                </div>
              </div>

              {enableNews && (
                <div className="space-y-4 pt-4 border-t border-gray-100 dark:border-zinc-800 animate-in fade-in slide-in-from-top-2">
                  {newsQuotes.map((quote, idx) => (
                    <div key={idx} className="bg-gray-50 dark:bg-zinc-800/50 p-4 rounded-2xl border border-gray-200 dark:border-zinc-700 relative">
                      <button onClick={() => removeNewsQuote(idx)} className="absolute top-4 right-4 text-gray-400 hover:text-red-500">
                        <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
                      </button>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
                        <div>
                          <label className="block text-xs font-bold text-gray-500 dark:text-gray-400 mb-1">新聞標題</label>
                          <input type="text" value={quote.title} onChange={e => updateNewsQuote(idx, 'title', e.target.value)} className="w-full px-4 py-2 border border-gray-300 dark:border-zinc-700 rounded-xl bg-white dark:bg-zinc-900 focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm" placeholder="例如：水費喊漲！" />
                        </div>
                        <div>
                          <label className="block text-xs font-bold text-gray-500 dark:text-gray-400 mb-1">新聞來源</label>
                          <input type="text" value={quote.source} onChange={e => updateNewsQuote(idx, 'source', e.target.value)} className="w-full px-4 py-2 border border-gray-300 dark:border-zinc-700 rounded-xl bg-white dark:bg-zinc-900 focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm" placeholder="例如：自由時報" />
                        </div>
                      </div>
                      <div className="mb-4">
                        <label className="block text-xs font-bold text-gray-500 dark:text-gray-400 mb-1">新聞連結 URL</label>
                        <input type="text" value={quote.url} onChange={e => updateNewsQuote(idx, 'url', e.target.value)} className="w-full px-4 py-2 border border-gray-300 dark:border-zinc-700 rounded-xl bg-white dark:bg-zinc-900 focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm" placeholder="https://" />
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-gray-500 dark:text-gray-400 mb-1">引用文字/摘要</label>
                        <textarea value={quote.snippet} onChange={e => updateNewsQuote(idx, 'snippet', e.target.value)} rows={3} className="w-full px-4 py-2 border border-gray-300 dark:border-zinc-700 rounded-xl bg-white dark:bg-zinc-900 focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm resize-none" placeholder="輸入摘要內容..."></textarea>
                      </div>
                    </div>
                  ))}
                  <button onClick={addNewsQuote} className="w-full py-3 border-2 border-dashed border-gray-300 dark:border-zinc-700 rounded-2xl text-sm font-bold text-gray-500 dark:text-gray-400 hover:border-blue-500 hover:text-blue-500 transition-colors flex items-center justify-center gap-2">
                    <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" /></svg>
                    新增一筆引用
                  </button>
                </div>
              )}
            </div>
          </section>
        )}

        {/* Step 4: Publish */}
        {currentStep === 4 && (
          <section className="animate-in fade-in slide-in-from-bottom-4 duration-500">
            <div className="mb-8">
              <h2 className="text-3xl font-black text-blue-600 dark:text-blue-400 mb-2">預覽與發布</h2>
              <p className="text-gray-500 dark:text-gray-400 leading-relaxed">定義互動方式並檢查您的提案，確認無誤後即可發布。</p>
            </div>
            
            <div className="space-y-6">
              {/* Poll Settings */}
              <div className="bg-white dark:bg-zinc-900 p-6 border border-gray-200 dark:border-zinc-800 rounded-3xl shadow-sm">
                <div className="flex items-center justify-between mb-4 cursor-pointer" onClick={() => setEnablePoll(!enablePoll)}>
                  <div className="flex items-center gap-2">
                    <svg className="w-5 h-5 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" /></svg>
                    <span className="text-xs font-bold text-gray-400 uppercase tracking-wider">建立投票 (選填)</span>
                  </div>
                  <div className={`w-12 h-6 rounded-full transition-colors p-1 flex items-center ${enablePoll ? 'bg-blue-600' : 'bg-gray-300 dark:bg-zinc-700'}`}>
                    <div className={`w-4 h-4 rounded-full bg-white transition-transform ${enablePoll ? 'translate-x-6' : ''}`}></div>
                  </div>
                </div>

                {enablePoll && (
                  <div className="space-y-4 pt-4 border-t border-gray-100 dark:border-zinc-800 animate-in fade-in slide-in-from-top-2">
                    <div>
                      <label className="block text-xs font-bold text-gray-500 dark:text-gray-400 mb-1">投票主題 / 問題</label>
                      <input type="text" value={pollQuestion} onChange={e => setPollQuestion(e.target.value)} className="w-full px-4 py-2 border border-gray-300 dark:border-zinc-700 rounded-xl bg-white dark:bg-zinc-900 focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm" placeholder="例如：你支持下個月起水費調漲嗎？" />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-gray-500 dark:text-gray-400 mb-2">投票選項</label>
                      <div className="space-y-2">
                        {pollOptions.map((opt, idx) => (
                          <div key={idx} className="flex items-center gap-2">
                            <input type="text" value={opt} onChange={e => updatePollOption(idx, e.target.value)} className="flex-grow px-4 py-2 border border-gray-300 dark:border-zinc-700 rounded-xl bg-white dark:bg-zinc-900 focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm" placeholder={`選項 ${idx + 1}`} />
                            <button onClick={() => removePollOption(idx)} className="text-red-500 hover:text-red-600 p-2">
                              <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" /></svg>
                            </button>
                          </div>
                        ))}
                      </div>
                      <button onClick={addPollOption} className="mt-3 text-xs font-bold text-blue-600 dark:text-blue-400 flex items-center gap-1 hover:underline">
                        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v3m0 0v3m0-3h3m-3 0H9m12 0a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
                        新增選項
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Preview Card */}
              <div className="bg-white dark:bg-zinc-900 p-8 border border-gray-200 dark:border-zinc-800 rounded-3xl shadow-sm">
                <div className="flex justify-between items-center mb-6">
                  <span className="text-xs font-bold text-gray-400 uppercase tracking-widest">提案預覽</span>
                  <span className="px-2 py-1 bg-gray-100 dark:bg-zinc-800 text-gray-500 dark:text-gray-400 rounded text-xs font-medium">草稿</span>
                </div>
                <h3 className="text-2xl font-black text-blue-600 dark:text-blue-400 mb-3 break-words">{title || '未命名議題'}</h3>
                <div className="flex flex-wrap gap-2">
                  {tags.map(tag => (
                    <span key={tag} className="px-2 py-1 bg-gray-100 dark:bg-zinc-800 text-gray-600 dark:text-gray-300 rounded text-xs font-medium">{tag}</span>
                  ))}
                </div>
                <div className="mt-6 pt-6 border-t border-gray-100 dark:border-zinc-800 flex items-center gap-2 text-xs text-gray-500">
                  <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
                  發布後將無法修改，請確認內容正確。
                </div>
              </div>
            </div>
          </section>
        )}

        {/* Navigation Buttons */}
        <div className="flex justify-between items-center pt-8 border-t border-gray-200 dark:border-zinc-800 mt-8">
          <button
            onClick={handlePrev}
            className={`px-6 py-3 font-bold text-gray-500 hover:bg-gray-100 dark:hover:bg-zinc-900 rounded-xl transition-all flex items-center gap-2 ${currentStep === 1 ? 'invisible' : ''}`}
          >
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 19l-7-7m0 0l7-7m-7 7h18" /></svg>
            上一步
          </button>
          
          {currentStep < totalSteps ? (
            <button
              onClick={handleNext}
              className="bg-blue-600 text-white px-8 py-3 rounded-xl font-bold hover:bg-blue-700 shadow-md shadow-blue-500/20 transition-all flex items-center gap-2"
            >
              下一步
              <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M14 5l7 7m0 0l-7 7m7-7H3" /></svg>
            </button>
          ) : (
            <button
              onClick={handleSubmit}
              disabled={isSubmitting}
              className="bg-blue-600 text-white px-8 py-3 rounded-xl font-bold hover:bg-blue-700 shadow-md shadow-blue-500/20 transition-all flex items-center gap-2 disabled:opacity-50"
            >
              {isSubmitting ? '發布中...' : '發布議題'}
              <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 19l9 2-9-18-9 18 9-2zm0 0v-8" /></svg>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
