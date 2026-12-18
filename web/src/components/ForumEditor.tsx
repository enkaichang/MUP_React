'use client';

import { useState, useRef, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { createArticle, editArticle } from '@/app/actions/article';
import { Bold, Heading2, List, ListOrdered, ImageIcon, Link2, BarChart3, Plus, Trash2 } from 'lucide-react';
import DOMPurify from 'isomorphic-dompurify';
import PostingTermsNotice from '@/components/PostingTermsNotice';
import { SanitizedContent } from '@/components/SanitizedContent';
import type { NewsQuote, Poll } from '@/types/supabase';
import { sanitizeUrl } from '@/utils/url';

const MAX_CONTENT_LENGTH = 500000;

interface ForumAsyncDebate {
  title?: string;
  background?: string;
  bg_image?: string;
}

interface ForumEditorInitialData {
  title?: string;
  hashtags?: string[];
  content?: string;
  imgs?: string[];
  poll?: Poll | null;
  news_quote?: NewsQuote[];
  async_debate?: ForumAsyncDebate | null;
}

interface PollDraftOption {
  id: number;
  text: string;
}

function compressImageToDataUrl(file: File, onDone: (dataUrl: string) => void) {
  const reader = new FileReader();
  reader.onload = (e) => {
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      let width = img.width;
      let height = img.height;

      const MAX_WIDTH = 800;
      if (width > MAX_WIDTH) {
        height = Math.round((height * MAX_WIDTH) / width);
        width = MAX_WIDTH;
      }

      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.drawImage(img, 0, 0, width, height);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.72);
        onDone(dataUrl);
      }
    };
    img.src = e.target?.result as string;
  };
  reader.readAsDataURL(file);
}

interface ForumEditorProps {
  initialData?: ForumEditorInitialData | null;
  isEdit?: boolean;
  articleId?: string;
}

export default function ForumEditor({ initialData = null, isEdit = false, articleId }: ForumEditorProps) {
  const router = useRouter();
  const [currentStep, setCurrentStep] = useState(1);
  const totalSteps = 4;
  
  const [title, setTitle] = useState(initialData?.title || '');
  const [tags, setTags] = useState<string[]>(initialData?.hashtags || []);
  const [customTag, setCustomTag] = useState('');
  
  const [content, setContent] = useState(initialData?.content || '');
  const [coverImage, setCoverImage] = useState(
    Array.isArray(initialData?.imgs) && initialData.imgs.length > 0 ? initialData.imgs[0] : ''
  );

  const initialPollOptions: PollDraftOption[] =
    initialData?.poll?.options && initialData.poll.options.length >= 2
      ? initialData.poll.options.slice(0, 6).map((opt, idx) => ({
          id: typeof opt.id === 'number' && opt.id > 0 ? opt.id : idx + 1,
          text: opt.text || '',
        }))
      : [
          { id: 1, text: '' },
          { id: 2, text: '' },
        ];
  const [enablePoll, setEnablePoll] = useState(
    Boolean(initialData?.poll?.options && initialData.poll.options.length >= 2)
  );
  const [pollOptions, setPollOptions] = useState<PollDraftOption[]>(initialPollOptions);
  
  const [enableNews, setEnableNews] = useState(Boolean(initialData?.news_quote && initialData.news_quote.length > 0));
  const [newsQuotes, setNewsQuotes] = useState<NewsQuote[]>(initialData?.news_quote || []);
  
  const [enableAsyncDebate, setEnableAsyncDebate] = useState(!!initialData?.async_debate);
  const [debateTopic, setDebateTopic] = useState(initialData?.async_debate?.title || '');
  const [debateBackground, setDebateBackground] = useState(initialData?.async_debate?.background || '');
  const [debateBgImage, setDebateBgImage] = useState(initialData?.async_debate?.bg_image || '');
  
  const [isSubmitting, setIsSubmitting] = useState(false);
  const editorRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const coverImageInputRef = useRef<HTMLInputElement>(null);
  const debateBgInputRef = useRef<HTMLInputElement>(null);

  const isContentOverLimit = content.length > MAX_CONTENT_LENGTH;

  useEffect(() => {
    if (editorRef.current && content && !editorRef.current.innerHTML) {
      editorRef.current.innerHTML = DOMPurify.sanitize(content);
    }
  }, [content, currentStep]);

  const handleNext = () => {
    if (currentStep < totalSteps) setCurrentStep(currentStep + 1);
  };

  const handlePrev = () => {
    if (currentStep > 1) setCurrentStep(currentStep - 1);
  };

  const execCmd = (command: string, value: string | null = null) => {
    if (command === 'createLink') {
      const safeUrl = sanitizeUrl(value);
      if (!safeUrl || safeUrl === '#') {
        return;
      }
      value = safeUrl;
    }
    document.execCommand(command, false, value || undefined);
    if (editorRef.current) {
      setContent(editorRef.current.innerHTML);
    }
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
    if (pollOptions.length >= 6) return;
    const maxId = pollOptions.reduce((m, o) => Math.max(m, o.id), 0);
    setPollOptions([...pollOptions, { id: maxId + 1, text: '' }]);
  };

  const updatePollOption = (index: number, value: string) => {
    setPollOptions(prev => prev.map((opt, idx) => (idx === index ? { ...opt, text: value } : opt)));
  };

  const removePollOption = (index: number) => {
    if (pollOptions.length <= 2) return;
    setPollOptions(prev => prev.filter((_, idx) => idx !== index));
  };

  const handleSubmit = async () => {
    if (isSubmitting) return;
    const hasMeaningfulContent = Boolean(content.replace(/<[^>]*>?/gm, '').trim()) || content.includes('<img');
    if (!title.trim() || !hasMeaningfulContent) {
      alert("請填寫標題與內容！");
      return;
    }
    if (content.length > MAX_CONTENT_LENGTH) {
      alert(`文章內容過長（目前 ${content.length.toLocaleString()} 字元，上限 ${MAX_CONTENT_LENGTH.toLocaleString()} 字元），請精簡內容或減少圖片數量。`);
      return;
    }
    if (enableAsyncDebate && !debateTopic.trim()) {
      alert("請填寫非同步辯論議題名稱！");
      return;
    }

    const cleanedPollOptions = enablePoll
      ? pollOptions
          .map(o => ({ id: o.id, text: o.text.trim() }))
          .filter(o => o.text.length > 0)
      : [];
    if (enablePoll && (cleanedPollOptions.length < 2 || cleanedPollOptions.length > 6)) {
      alert("若啟用投票，請填寫 2 到 6 個有效的投票選項！");
      return;
    }
    
    setIsSubmitting(true);
    
    try {
      let finalDebateBgImage = debateBgImage;
      if (enableAsyncDebate && !finalDebateBgImage) {
        const imgMatch = content.match(/<img[^>]+src="([^">]+)"/);
        if (imgMatch) {
          finalDebateBgImage = imgMatch[1];
        }
      }

      const asyncDebateData = enableAsyncDebate ? { title: debateTopic.trim(), background: debateBackground.trim(), bg_image: finalDebateBgImage } : null;
      const pollPayload = enablePoll ? { options: cleanedPollOptions } : null;
      const imgsPayload = coverImage.trim() ? [coverImage.trim()] : [];
      const res = isEdit && articleId 
        ? await editArticle(articleId, title, content, tags, asyncDebateData, enableNews ? newsQuotes : [], pollPayload, imgsPayload)
        : await createArticle(title, content, tags, asyncDebateData, enableNews ? newsQuotes : [], pollPayload, imgsPayload);
      if (res.error) {
        alert('儲存失敗: ' + res.error);
      } else {
        alert(isEdit ? '文章更新成功！' : '文章發布成功！');
        router.push('/forum');
        router.refresh();
      }
    } catch {
      alert('儲存失敗');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleInsertImage = () => {
    fileInputRef.current?.click();
  };

  const handleImageUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    compressImageToDataUrl(file, (dataUrl) => {
      execCmd('insertImage', dataUrl);
    });

    event.target.value = '';
  };

  const handleCoverImageUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    compressImageToDataUrl(file, (dataUrl) => {
      setCoverImage(dataUrl);
    });

    event.target.value = '';
  };

  const handleDebateBgUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    compressImageToDataUrl(file, (dataUrl) => {
      setDebateBgImage(dataUrl);
    });

    event.target.value = '';
  };

  const handleCreateLink = () => {
    const url = prompt('請輸入連結網址:', 'https://');
    if (!url) return;
    const safeUrl = sanitizeUrl(url);
    if (safeUrl === '#') {
      alert('請輸入有效的 http://、https:// 或 / 開頭的連結網址');
      return;
    }
    execCmd('createLink', safeUrl);
  };

  return (
    <div className="pt-20 md:pt-36 pb-32 md:pb-20 px-4 md:px-8 w-full max-w-[1440px] mx-auto min-h-screen flex flex-col md:flex-row gap-8 lg:gap-16 bg-background text-foreground selection:bg-primary selection:text-white font-sans overflow-x-hidden relative">
      {/* Global Vignette Background */}

      {/* Mobile Stepper */}
      <div className="md:hidden flex justify-between items-center p-4 bg-white dark:bg-[#111111] border border-gray-200 dark:border-gray-800 rounded-2xl mb-4 shadow-sm">
        {[1, 2, 3, 4].map((step) => (
          <div key={step} className={`flex flex-col items-center gap-1 text-xs ${currentStep === step ? 'text-primary' : 'text-muted-foreground'}`}>
            <div className={`w-6 h-6 rounded-full border-2 flex items-center justify-center font-bold ${currentStep === step ? 'bg-primary border-primary text-white dark:text-slate-950' : 'border-gray-300 dark:border-gray-700'}`}>
              {step}
            </div>
            <span>{['基礎', '內容', '資料', '發布'][step - 1]}</span>
          </div>
        ))}
      </div>

      {/* Desktop Sidebar */}
      <aside className="hidden md:block w-64 flex-shrink-0">
        <div className="sticky top-36 space-y-4">
          <div className="font-bold text-xl text-primary mb-6 tracking-tight font-display">{isEdit ? '編輯文章' : '發布新文章'}</div>
          <nav className="flex flex-col gap-2">
            {[1, 2, 3, 4].map((step) => (
              <button
                key={step}
                type="button"
                onClick={() => setCurrentStep(step)}
                aria-current={currentStep === step ? 'step' : undefined}
                className={`w-full text-left flex items-center gap-3 p-3 rounded-xl cursor-pointer transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${currentStep === step ? 'bg-primary/10 text-primary font-semibold' : 'text-muted-foreground hover:bg-gray-100 dark:hover:bg-gray-900'}`}
              >
                <div className={`w-8 h-8 rounded-full border-2 flex items-center justify-center flex-shrink-0 font-bold text-sm transition-colors ${currentStep === step ? 'bg-primary border-primary text-white dark:text-slate-950' : 'border-gray-300 dark:border-gray-700'}`}>
                  {step}
                </div>
                <span>{['基礎設定', '背景敘述', '佐證資料', '預覽與發布'][step - 1]}</span>
              </button>
            ))}
          </nav>
        </div>
      </aside>

      {/* Main Content Form */}
      <div className="flex-1 min-w-0 w-full">
        {/* Step 1: Basics */}
        {currentStep === 1 && (
          <section className="animate-in fade-in slide-in-from-bottom-4 duration-500">
            <div className="mb-8">
              <div className="flex items-center gap-3 mb-4">
                <div className="w-2 h-2 rounded-full bg-primary animate-pulse"></div>
                <span className="text-[10px] font-bold tracking-[0.3em] text-muted-foreground uppercase">/ STEP 01</span>
              </div>
              <h2 className="text-4xl md:text-5xl font-black text-foreground tracking-tight mb-4 font-display">定義範圍</h2>
              <p className="text-muted-foreground leading-relaxed text-lg">請提供一個清晰且客觀的標題，具體說明公共政策或社會議題。</p>
            </div>
            
            <div className="space-y-6">
              <div className="bg-white dark:bg-[#111111] p-5 sm:p-8 border border-gray-200 dark:border-gray-800 rounded-[2.5rem] shadow-sm hover:shadow-xl transition-shadow duration-300">
                <label className="block text-xs font-bold text-muted-foreground uppercase tracking-[0.2em] mb-4">議題標題</label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="例如：第四區城市森林化計畫"
                  className="w-full px-5 py-4 border border-gray-300 dark:border-gray-700 rounded-2xl bg-transparent focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition-all text-foreground placeholder-gray-400 dark:placeholder-gray-500 text-base sm:text-lg"
                />
              </div>

              <div className="bg-white dark:bg-[#111111] p-5 sm:p-8 border border-gray-200 dark:border-gray-800 rounded-[2.5rem] shadow-sm hover:shadow-xl transition-shadow duration-300">
                <div className="flex items-center gap-2 mb-6">
                  <svg className="w-5 h-5 text-muted-foreground shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 7h.01M7 3h5c.512 0 1.024.195 1.414.586l7 7a2 2 0 010 2.828l-7 7a2 2 0 01-2.828 0l-7-7A1.994 1.994 0 013 12V7a4 4 0 014-4z" /></svg>
                  <span className="text-xs font-bold text-muted-foreground uppercase tracking-[0.2em]">選擇話題分類</span>
                </div>
                <div className="flex flex-wrap gap-3">
                  {['社會議題', '財經', '其他'].map(tag => (
                    <button
                      key={tag}
                      type="button"
                      onClick={() => toggleTag(tag)}
                      className={`min-h-[44px] px-5 py-2 rounded-full text-sm font-medium border transition-colors ${tags.includes(tag) ? 'bg-primary text-white dark:text-slate-950 border-primary shadow-lg shadow-primary/20' : 'bg-gray-50 dark:bg-[#161616] text-muted-foreground border-gray-200 dark:border-gray-800 hover:border-primary hover:text-primary'}`}
                    >
                      {tag}
                    </button>
                  ))}
                  
                  <div className="flex items-center gap-2 w-full sm:w-auto sm:ml-2">
                    <input
                      type="text"
                      value={customTag}
                      onChange={(e) => setCustomTag(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                          e.preventDefault();
                          addCustomTag();
                        }
                      }}
                      placeholder="自訂標籤..."
                      className="flex-1 min-w-0 sm:w-40 bg-gray-50 dark:bg-[#161616] border border-gray-200 dark:border-gray-800 rounded-full px-5 py-2.5 min-h-[44px] text-base sm:text-sm focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary text-foreground placeholder-gray-400 dark:placeholder-gray-600"
                    />
                    <button type="button" onClick={addCustomTag} className="shrink-0 min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full text-muted-foreground hover:text-primary transition-colors" aria-label="新增標籤">
                      <svg className="w-6 h-6" fill="currentColor" viewBox="0 0 20 20"><path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm1-11a1 1 0 10-2 0v2H7a1 1 0 100 2h2v2a1 1 0 102 0v-2h2a1 1 0 100-2h-2V7z" clipRule="evenodd" /></svg>
                    </button>
                  </div>
                </div>
              </div>

              <div className="bg-white dark:bg-[#111111] p-5 sm:p-8 border border-gray-200 dark:border-gray-800 rounded-[2.5rem] shadow-sm hover:shadow-xl transition-shadow duration-300">
                <label className="block text-xs font-bold text-muted-foreground uppercase tracking-[0.2em] mb-4">封面圖片 (選填)</label>
                <div className="space-y-4">
                  <div className="flex flex-col sm:flex-row gap-3">
                    <input
                      type="text"
                      value={coverImage}
                      onChange={(e) => setCoverImage(e.target.value)}
                      placeholder="貼上圖片網址 https://... 或點擊右側上傳"
                      className="flex-1 min-w-0 px-5 py-3 border border-gray-300 dark:border-gray-700 rounded-full bg-transparent focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary text-base sm:text-sm text-foreground placeholder-gray-400 dark:placeholder-gray-500"
                    />
                    <button
                      type="button"
                      onClick={() => coverImageInputRef.current?.click()}
                      className="min-h-[44px] px-5 py-2.5 rounded-full bg-primary/10 text-primary border border-primary/20 text-sm font-bold hover:bg-primary/20 transition-colors inline-flex items-center justify-center gap-2 shrink-0"
                    >
                      <ImageIcon className="w-4 h-4" />
                      上傳封面
                    </button>
                    {coverImage && (
                      <button
                        type="button"
                        onClick={() => setCoverImage('')}
                        className="min-h-[44px] px-4 py-2.5 rounded-full bg-error/10 text-error text-sm font-bold hover:bg-error/20 transition-colors shrink-0"
                      >
                        移除
                      </button>
                    )}
                  </div>
                  <input
                    type="file"
                    ref={coverImageInputRef}
                    accept="image/*"
                    className="hidden"
                    onChange={handleCoverImageUpload}
                  />
                  <p className="text-xs text-muted-foreground">若留空且文章內含圖片，系統將自動以第一張內文圖片作為封面。</p>
                </div>
              </div>
            </div>
          </section>
        )}

        {/* Step 2: Content */}
        {currentStep === 2 && (
          <section className="animate-in fade-in slide-in-from-bottom-4 duration-500">
            <div className="mb-8">
              <div className="flex items-center gap-3 mb-4">
                <div className="w-2 h-2 rounded-full bg-primary animate-pulse"></div>
                <span className="text-[10px] font-bold tracking-[0.3em] text-muted-foreground uppercase">/ STEP 02</span>
              </div>
              <h2 className="text-4xl md:text-5xl font-black text-foreground tracking-tight mb-4 font-display">背景敘述</h2>
              <p className="text-muted-foreground leading-relaxed text-lg">說明脈絡、現狀，以及為何此議題需要大眾共同關注。</p>
            </div>
            
            <div className="bg-white dark:bg-[#111111] border border-gray-200 dark:border-gray-800 rounded-[2.5rem] shadow-sm hover:shadow-xl transition-shadow duration-300 overflow-hidden flex flex-col min-h-[420px] sm:min-h-[600px]">
              <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 p-3 sm:p-4 border-b border-gray-200 dark:border-gray-800 bg-gray-50 dark:bg-[#0a0a0a]">
                <input 
                  type="file" 
                  ref={fileInputRef} 
                  accept="image/*" 
                  className="hidden" 
                  onChange={handleImageUpload} 
                />
                <button type="button" onClick={() => execCmd('bold')} className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full text-muted-foreground hover:bg-gray-200 dark:hover:bg-gray-800 hover:text-foreground transition-colors" title="粗體" aria-label="粗體"><Bold className="w-5 h-5" /></button>
                <button type="button" onClick={() => execCmd('formatBlock', 'H2')} className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full text-muted-foreground hover:bg-gray-200 dark:hover:bg-gray-800 hover:text-foreground transition-colors" title="標題" aria-label="標題"><Heading2 className="w-5 h-5" /></button>
                <div className="w-px h-6 bg-gray-300 dark:bg-gray-700 mx-1 sm:mx-2"></div>
                <button type="button" onClick={() => execCmd('insertUnorderedList')} className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full text-muted-foreground hover:bg-gray-200 dark:hover:bg-gray-800 hover:text-foreground transition-colors" title="項目符號" aria-label="項目符號"><List className="w-5 h-5" /></button>
                <button type="button" onClick={() => execCmd('insertOrderedList')} className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full text-muted-foreground hover:bg-gray-200 dark:hover:bg-gray-800 hover:text-foreground transition-colors" title="編號列表" aria-label="編號列表"><ListOrdered className="w-5 h-5" /></button>
                <div className="w-px h-6 bg-gray-300 dark:bg-gray-700 mx-1 sm:mx-2"></div>
                <button type="button" onClick={handleInsertImage} className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full text-muted-foreground hover:bg-gray-200 dark:hover:bg-gray-800 hover:text-foreground transition-colors" title="插入圖片" aria-label="插入圖片"><ImageIcon className="w-5 h-5" /></button>
                <button type="button" onClick={handleCreateLink} className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full text-muted-foreground hover:bg-gray-200 dark:hover:bg-gray-800 hover:text-foreground transition-colors" title="插入連結" aria-label="插入連結"><Link2 className="w-5 h-5" /></button>
              </div>
              <div 
                ref={editorRef}
                className="flex-1 p-4 sm:p-8 break-words [overflow-wrap:anywhere] overflow-x-auto text-foreground focus:outline-none focus:ring-0 prose prose-lg md:prose-xl max-w-none placeholder-gray-400 dark:placeholder-gray-600 prose-headings:font-display prose-headings:tracking-tighter prose-headings:text-foreground prose-h1:text-4xl prose-h2:text-3xl prose-h3:text-2xl prose-p:text-foreground/80 prose-p:leading-[1.8] prose-p:font-medium prose-a:text-primary prose-a:font-semibold prose-a:decoration-primary/30 hover:prose-a:decoration-primary prose-a:underline-offset-4 prose-a:transition-all prose-strong:text-foreground prose-strong:font-bold prose-blockquote:border-l-4 prose-blockquote:border-primary prose-blockquote:bg-primary/5 prose-blockquote:py-4 prose-blockquote:px-6 prose-blockquote:rounded-r-2xl prose-blockquote:font-medium prose-blockquote:not-italic prose-blockquote:text-foreground/90 prose-ul:list-disc prose-ol:list-decimal prose-li:marker:text-primary/70 prose-img:!w-full prose-img:!max-w-full prose-img:!h-auto prose-img:!rounded-[2.5rem] prose-img:!shadow-2xl prose-img:!border-none prose-img:!outline-none prose-img:!my-12 prose-img:!object-cover prose-hr:border-gray-100"
                contentEditable
                suppressContentEditableWarning
                onInput={(e) => setContent(e.currentTarget.innerHTML)}
                data-placeholder="在這裡開始書寫你的見解..."
              />
            </div>
            {isContentOverLimit && (
              <div role="alert" className="mt-4 p-4 rounded-2xl bg-error/10 border border-error/30 text-error text-sm font-semibold">
                文章內容（含內嵌圖片資料）已超過 {MAX_CONTENT_LENGTH.toLocaleString()} 字元上限（目前 {content.length.toLocaleString()} 字元），請精簡文字或減少圖片後再發布。
              </div>
            )}
            <PostingTermsNotice variant="compact" className="mt-6" />
          </section>
        )}

        {/* Step 3: Data */}
        {currentStep === 3 && (
          <section className="animate-in fade-in slide-in-from-bottom-4 duration-500">
            <div className="mb-8">
              <div className="flex items-center gap-3 mb-4">
                <div className="w-2 h-2 rounded-full bg-primary animate-pulse"></div>
                <span className="text-[10px] font-bold tracking-[0.3em] text-muted-foreground uppercase">/ STEP 03</span>
              </div>
              <h2 className="text-4xl md:text-5xl font-black text-foreground tracking-tight mb-4 font-display">佐證資料</h2>
              <p className="text-muted-foreground leading-relaxed text-lg">添加數據圖表或外部新聞來源，為辯論建立高品質的資訊基礎。</p>
            </div>
            
            <div className="bg-white dark:bg-[#111111] p-5 sm:p-8 border border-gray-200 dark:border-gray-800 rounded-[2.5rem] shadow-sm hover:shadow-xl transition-shadow duration-300">
              <button
                type="button"
                role="switch"
                aria-checked={enableNews}
                className="w-full text-left flex items-center justify-between gap-3 mb-6 cursor-pointer group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-xl"
                onClick={() => setEnableNews(!enableNews)}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <svg className="w-6 h-6 shrink-0 text-muted-foreground group-hover:text-primary transition-colors" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 20H5a2 2 0 01-2-2V6a2 2 0 012-2h10a2 2 0 012 2v1m2 13a2 2 0 01-2-2V7m2 13a2 2 0 002-2V9a2 2 0 00-2-2h-2m-4-3H9M7 16h6M7 8h6v4H7V8z" /></svg>
                  <span className="text-sm font-bold text-muted-foreground group-hover:text-foreground uppercase tracking-[0.2em] transition-colors">引用外部新聞 (選填)</span>
                </div>
                <div className={`w-14 h-7 shrink-0 rounded-full transition-colors p-1 flex items-center ${enableNews ? 'bg-primary' : 'bg-gray-300 dark:bg-gray-700'}`}>
                  <div className={`w-5 h-5 rounded-full bg-white transition-transform duration-300 ${enableNews ? 'translate-x-7' : ''}`}></div>
                </div>
              </button>

              {enableNews && (
                <div className="space-y-6 pt-6 border-t border-gray-200 dark:border-gray-800 animate-in fade-in slide-in-from-top-2">
                  {newsQuotes.map((quote, idx) => (
                    <div key={idx} className="bg-gray-50 dark:bg-[#161616] p-4 sm:p-6 rounded-2xl border border-gray-200 dark:border-gray-800 relative">
                      <div className="flex items-center justify-between gap-2 mb-4">
                        <span className="text-xs font-bold text-muted-foreground uppercase tracking-wider">引用 #{idx + 1}</span>
                        <button type="button" onClick={() => removeNewsQuote(idx)} className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center text-muted-foreground hover:text-error transition-colors bg-white dark:bg-[#0a0a0a] rounded-full border border-gray-200 dark:border-gray-700 shadow-sm shrink-0" aria-label="移除引用">
                          <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
                        </button>
                      </div>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-5 mb-5">
                        <div>
                          <label className="block text-xs font-bold text-muted-foreground mb-2 tracking-wide">新聞標題</label>
                          <input type="text" value={quote.title || ''} onChange={e => updateNewsQuote(idx, 'title', e.target.value)} className="w-full px-4 py-3 border border-gray-300 dark:border-gray-700 rounded-full bg-white dark:bg-[#0a0a0a] focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary text-base sm:text-sm text-foreground placeholder-gray-400 dark:placeholder-gray-600 transition-all" placeholder="例如：水費喊漲！" />
                        </div>
                        <div>
                          <label className="block text-xs font-bold text-muted-foreground mb-2 tracking-wide">新聞來源</label>
                          <input type="text" value={quote.source || ''} onChange={e => updateNewsQuote(idx, 'source', e.target.value)} className="w-full px-4 py-3 border border-gray-300 dark:border-gray-700 rounded-full bg-white dark:bg-[#0a0a0a] focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary text-base sm:text-sm text-foreground placeholder-gray-400 dark:placeholder-gray-600 transition-all" placeholder="例如：自由時報" />
                        </div>
                      </div>
                      <div className="mb-5">
                        <label className="block text-xs font-bold text-muted-foreground mb-2 tracking-wide">新聞連結 URL</label>
                        <input type="text" value={quote.url || ''} onChange={e => updateNewsQuote(idx, 'url', e.target.value)} className="w-full px-4 py-3 border border-gray-300 dark:border-gray-700 rounded-full bg-white dark:bg-[#0a0a0a] focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary text-base sm:text-sm text-foreground placeholder-gray-400 dark:placeholder-gray-600 transition-all" placeholder="https://" />
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-muted-foreground mb-2 tracking-wide">引用文字/摘要</label>
                        <textarea value={quote.snippet || ''} onChange={e => updateNewsQuote(idx, 'snippet', e.target.value)} rows={3} className="w-full px-4 py-3 border border-gray-300 dark:border-gray-700 rounded-xl bg-white dark:bg-[#0a0a0a] focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary text-base sm:text-sm resize-none text-foreground placeholder-gray-400 dark:placeholder-gray-600 transition-all" placeholder="輸入摘要內容..."></textarea>
                      </div>
                    </div>
                  ))}
                  <button type="button" onClick={addNewsQuote} className="w-full py-4 border-2 border-dashed border-gray-300 dark:border-gray-700 rounded-full text-sm font-bold text-muted-foreground hover:border-primary hover:text-primary transition-all flex items-center justify-center gap-2 hover:bg-primary/5">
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
              <div className="flex items-center gap-3 mb-4">
                <div className="w-2 h-2 rounded-full bg-primary animate-pulse"></div>
                <span className="text-[10px] font-bold tracking-[0.3em] text-muted-foreground uppercase">/ STEP 04</span>
              </div>
              <h2 className="text-4xl md:text-5xl font-black text-foreground tracking-tight mb-4 font-display">預覽與發布</h2>
              <p className="text-muted-foreground leading-relaxed text-lg">定義互動方式並檢查您的提案，確認無誤後即可發布。</p>
            </div>
            
            <div className="space-y-6">
              {/* Poll Builder */}
              <div className="bg-white dark:bg-[#111111] p-5 sm:p-8 border border-gray-200 dark:border-gray-800 rounded-[2.5rem] shadow-sm hover:shadow-xl transition-shadow duration-300">
                <button
                  type="button"
                  role="switch"
                  aria-checked={enablePoll}
                  className="w-full text-left flex items-center justify-between gap-3 mb-6 cursor-pointer group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-xl"
                  onClick={() => setEnablePoll(!enablePoll)}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <BarChart3 className="w-6 h-6 shrink-0 text-muted-foreground group-hover:text-primary transition-colors" />
                    <span className="text-sm font-bold text-muted-foreground group-hover:text-foreground uppercase tracking-[0.2em] transition-colors">發起文章投票 (選填)</span>
                  </div>
                  <div className={`w-14 h-7 shrink-0 rounded-full transition-colors p-1 flex items-center ${enablePoll ? 'bg-primary' : 'bg-gray-300 dark:bg-gray-700'}`}>
                    <div className={`w-5 h-5 rounded-full bg-white transition-transform duration-300 ${enablePoll ? 'translate-x-7' : ''}`}></div>
                  </div>
                </button>

                {enablePoll && (
                  <div className="space-y-4 pt-6 border-t border-gray-200 dark:border-gray-800 animate-in fade-in slide-in-from-top-2">
                    <p className="text-xs text-muted-foreground">設定 2 到 6 個投票選項（編輯現有選項將保留原選項票數）。</p>
                    <div className="space-y-3">
                      {pollOptions.map((opt, idx) => (
                        <div key={opt.id} className="flex items-center gap-2">
                          <span className="text-xs font-bold text-muted-foreground w-6 shrink-0 text-center">#{idx + 1}</span>
                          <input
                            type="text"
                            value={opt.text}
                            onChange={(e) => updatePollOption(idx, e.target.value)}
                            maxLength={120}
                            placeholder={`選項 ${idx + 1}...`}
                            aria-label={`投票選項 ${idx + 1}`}
                            className="flex-1 min-w-0 px-4 py-2.5 min-h-[44px] border border-gray-300 dark:border-gray-700 rounded-full bg-white dark:bg-[#0a0a0a] focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary text-base sm:text-sm text-foreground"
                          />
                          {pollOptions.length > 2 && (
                            <button
                              type="button"
                              onClick={() => removePollOption(idx)}
                              aria-label={`移除選項 ${idx + 1}`}
                              className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-full text-muted-foreground hover:text-error hover:bg-error/10 transition-colors shrink-0"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                    {pollOptions.length < 6 && (
                      <button
                        type="button"
                        onClick={addPollOption}
                        className="w-full py-3 min-h-[44px] border-2 border-dashed border-gray-300 dark:border-gray-700 rounded-full text-sm font-bold text-muted-foreground hover:border-primary hover:text-primary transition-all flex items-center justify-center gap-2 hover:bg-primary/5"
                      >
                        <Plus className="w-4 h-4" />
                        新增投票選項 ({pollOptions.length}/6)
                      </button>
                    )}
                  </div>
                )}
              </div>

              {/* Async Debate Settings */}
              <div className="bg-white dark:bg-[#111111] p-5 sm:p-8 border border-gray-200 dark:border-gray-800 rounded-[2.5rem] shadow-sm hover:shadow-xl transition-shadow duration-300">
                <button
                  type="button"
                  role="switch"
                  aria-checked={enableAsyncDebate}
                  className="w-full text-left flex items-center justify-between gap-3 mb-6 cursor-pointer group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-xl"
                  onClick={() => setEnableAsyncDebate(!enableAsyncDebate)}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <svg className="w-6 h-6 shrink-0 text-muted-foreground group-hover:text-primary transition-colors" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 8h2a2 2 0 012 2v6a2 2 0 01-2 2h-2v4l-4-4H9a1.994 1.994 0 01-1.414-.586m0 0L11 14h4a2 2 0 002-2V6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2v4l.586-.586z" /></svg>
                    <span className="text-sm font-bold text-muted-foreground group-hover:text-foreground uppercase tracking-[0.2em] transition-colors">發起非同步辯論 (選填)</span>
                  </div>
                  <div className={`w-14 h-7 shrink-0 rounded-full transition-colors p-1 flex items-center ${enableAsyncDebate ? 'bg-primary' : 'bg-gray-300 dark:bg-gray-700'}`}>
                    <div className={`w-5 h-5 rounded-full bg-white transition-transform duration-300 ${enableAsyncDebate ? 'translate-x-7' : ''}`}></div>
                  </div>
                </button>

                {enableAsyncDebate && (
                  <div className="space-y-5 pt-6 border-t border-gray-200 dark:border-gray-800 animate-in fade-in slide-in-from-top-2">
                    <div>
                      <label className="block text-xs font-bold text-muted-foreground mb-2 tracking-wide">議題名稱</label>
                      <input type="text" value={debateTopic} onChange={e => setDebateTopic(e.target.value)} className="w-full px-4 py-3 border border-gray-300 dark:border-gray-700 rounded-full bg-white dark:bg-[#0a0a0a] focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary text-base sm:text-sm text-foreground placeholder-gray-400 dark:placeholder-gray-600 transition-all" placeholder="例如：水費是否應該調漲？" />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-muted-foreground mb-3 tracking-wide">背景敘述</label>
                      <textarea value={debateBackground} onChange={e => setDebateBackground(e.target.value)} rows={4} className="w-full px-4 py-3 border border-gray-300 dark:border-gray-700 rounded-2xl bg-white dark:bg-[#0a0a0a] focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary text-base sm:text-sm resize-none text-foreground placeholder-gray-400 dark:placeholder-gray-600 transition-all" placeholder="為辯論提供必要的背景資訊..."></textarea>
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-muted-foreground mb-3 tracking-wide">背景圖片 (選填)</label>
                      <div className="flex flex-col gap-4">
                        {debateBgImage ? (
                          <div className="relative w-full h-48 rounded-2xl overflow-hidden group">
                            <img src={debateBgImage} alt="Debate Background" className="w-full h-full object-cover" />
                            <div className="absolute inset-0 bg-black/40 md:bg-black/50 opacity-100 md:opacity-0 md:group-hover:opacity-100 transition-opacity flex items-center justify-center">
                              <button type="button" onClick={() => setDebateBgImage('')} className="px-5 py-2.5 min-h-[44px] bg-error text-white rounded-full text-sm font-bold shadow-lg">移除圖片</button>
                            </div>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => debateBgInputRef.current?.click()}
                            className="w-full h-32 border-2 border-dashed border-gray-300 dark:border-gray-700 rounded-2xl flex flex-col items-center justify-center cursor-pointer hover:border-primary hover:bg-primary/5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                          >
                            <ImageIcon className="w-6 h-6 text-muted-foreground mb-2" />
                            <span className="text-sm font-bold text-muted-foreground">點擊上傳背景圖片</span>
                            <span className="text-xs text-muted-foreground/60 mt-1">若未上傳，將自動取用文章內第一張圖片，或留白</span>
                          </button>
                        )}
                        <input 
                          type="file" 
                          ref={debateBgInputRef} 
                          accept="image/*" 
                          className="hidden" 
                          onChange={handleDebateBgUpload} 
                        />
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Preview Card */}
              <div className="bg-white dark:bg-[#111111] p-6 sm:p-10 border border-gray-200 dark:border-gray-800 rounded-[2.5rem] shadow-sm hover:shadow-xl transition-shadow duration-300">
                <div className="flex justify-between items-center mb-8">
                  <span className="text-xs font-bold text-muted-foreground uppercase tracking-[0.2em]">提案預覽</span>
                  <span className="px-3 py-1.5 bg-gray-100 dark:bg-[#1a1a1a] text-muted-foreground rounded-lg text-xs font-bold border border-gray-200 dark:border-gray-800">{isEdit ? '編輯中' : '草稿'}</span>
                </div>
                <h3 className="text-2xl sm:text-3xl font-bold text-foreground tracking-tight mb-4 break-words font-display">{title || '未命名議題'}</h3>
                <div className="flex flex-wrap gap-2">
                  {tags.map(tag => (
                    <span key={tag} className="px-3 py-1.5 bg-gray-100 dark:bg-[#1a1a1a] text-muted-foreground border border-gray-200 dark:border-gray-800 rounded-lg text-xs font-bold break-words">{tag}</span>
                  ))}
                </div>
                <div className="mt-6 pt-6 border-t border-gray-100 dark:border-gray-800">
                  {content && content.replace(/<[^>]*>?/gm, '').trim() ? (
                    <div className="max-h-64 overflow-y-auto pr-2">
                      <SanitizedContent
                        content={content}
                        className="prose dark:prose-invert prose-sm sm:prose-base max-w-none prose-p:text-foreground/80 prose-img:max-w-full prose-img:h-auto prose-img:rounded-2xl"
                      />
                    </div>
                  ) : (
                    <p className="text-sm text-muted-foreground italic">尚未填寫文章內容</p>
                  )}
                  {(enableNews || enableAsyncDebate || enablePoll) && (
                    <div className="mt-4 flex flex-wrap gap-3 text-xs text-muted-foreground">
                      {enablePoll && (
                        <span className="px-3 py-1 rounded-full bg-primary/10 text-primary font-bold">
                          已設定 {pollOptions.filter(o => o.text.trim()).length} 個投票選項
                        </span>
                      )}
                      {enableNews && (
                        <span className="px-3 py-1 rounded-full bg-primary/10 text-primary font-bold">
                          已附加 {newsQuotes.length} 筆引用新聞
                        </span>
                      )}
                      {enableAsyncDebate && (
                        <span className="px-3 py-1 rounded-full bg-primary/10 text-primary font-bold">
                          已開啟非同步辯論{debateTopic ? `：${debateTopic}` : ''}
                        </span>
                      )}
                    </div>
                  )}
                </div>
                <div className="mt-8 pt-8 border-t border-gray-200 dark:border-gray-800 flex items-center gap-2 text-sm text-muted-foreground bg-primary/5 dark:bg-primary/10 p-4 rounded-xl border-l-4 border-primary">
                  <svg className="w-5 h-5 shrink-0 text-primary" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
                  {isEdit ? '儲存後將更新公開文章內容，請確認修改正確。' : '發布後將無法修改，請確認內容正確。'}
                </div>
              </div>

              <PostingTermsNotice variant="card" />
            </div>
          </section>
        )}

        {/* Navigation Buttons */}
        <div className="flex flex-wrap justify-between items-center gap-3 pt-8 border-t border-gray-200 dark:border-gray-800 mt-12 mb-10">
          <button
            type="button"
            onClick={handlePrev}
            className={`min-h-[44px] px-6 sm:px-8 py-3 sm:py-4 font-bold text-muted-foreground hover:text-foreground hover:bg-gray-100 dark:hover:bg-[#111111] border border-transparent hover:border-gray-200 dark:hover:border-gray-800 rounded-full transition-all flex items-center gap-2 sm:gap-3 whitespace-nowrap ${currentStep === 1 ? 'invisible' : ''}`}
          >
            <svg className="w-5 h-5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 19l-7-7m0 0l7-7m-7 7h18" /></svg>
            上一步
          </button>
          
          {currentStep < totalSteps ? (
            <button
              type="button"
              onClick={handleNext}
              className="min-h-[44px] bg-primary text-white dark:text-slate-950 px-7 sm:px-10 py-3 sm:py-4 rounded-full font-bold hover:bg-primary/90 hover:shadow-xl hover:shadow-primary/20 hover:-translate-y-1 transition-all flex items-center gap-2 sm:gap-3 whitespace-nowrap"
            >
              下一步
              <svg className="w-5 h-5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M14 5l7 7m0 0l-7 7m7-7H3" /></svg>
            </button>
          ) : (
            <button
              type="button"
              onClick={handleSubmit}
              disabled={isSubmitting}
              className="min-h-[44px] bg-primary text-white dark:text-slate-950 px-7 sm:px-10 py-3 sm:py-4 rounded-full font-bold hover:bg-primary/90 hover:shadow-xl hover:shadow-primary/20 hover:-translate-y-1 transition-all flex items-center gap-2 sm:gap-3 whitespace-nowrap disabled:opacity-50 disabled:hover:translate-y-0 disabled:hover:shadow-none"
            >
              {isSubmitting ? (isEdit ? '儲存中...' : '發布中...') : (isEdit ? '儲存變更' : '發布議題')}
              <svg className="w-5 h-5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 19l9 2-9-18-9 18 9-2zm0 0v-8" /></svg>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
