import { MouseEvent, useEffect, useMemo, useRef, useState } from 'react';
import { convertFileSrc, invoke } from '@tauri-apps/api/core';
import { repo } from './db';
import type { Course, Edge, GraphData, KnowledgeBlock, Stats } from './types';

const DEFAULT_TAGS = ['核心概念', '公式记忆', '拓展知识', '例题'];
const TAG_CLASS: Record<string, string> = {
  核心概念: 'tag-core',
  公式记忆: 'tag-formula',
  拓展知识: 'tag-extension',
  例题: 'tag-example'
};

type ModalState =
  | null
  | { type: 'addCourse'; title: string; value: string; hint: string }
  | { type: 'addChapter'; title: string; value: string; hint: string }
  | { type: 'renameCourse'; title: string; value: string; hint: string; courseId: string }
  | { type: 'renameChapter'; title: string; value: string; hint: string; chapterId: string };

function plainText(html: string) {
  const div = document.createElement('div');
  div.innerHTML = html || '';
  return div.textContent || '';
}

function TagChip({ tag, active = false, onClick }: { tag: string; active?: boolean; onClick?: () => void }) {
  return (
    <span className={`tag-chip ${TAG_CLASS[tag] ?? ''} ${active ? 'active' : ''}`} onClick={onClick}>
      {tag}
    </span>
  );
}

export default function App() {
  const [courses, setCourses] = useState<Course[]>([]);
  const [activeCourseId, setActiveCourseId] = useState<string>('');
  const [activeChapterId, setActiveChapterId] = useState<string>('');
  const [graph, setGraph] = useState<GraphData>({ blocks: [], edges: [] });
  const [selectedBlockId, setSelectedBlockId] = useState<string>('');
  const [stats, setStats] = useState<Stats>({ courseCount: 0, chapterCount: 0, learningDays: 1 });
  const [view, setView] = useState<'graph' | 'editor'>('graph');
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState('');
  const [modal, setModal] = useState<ModalState>(null);
  const [modalInput, setModalInput] = useState('');
  const [customTag, setCustomTag] = useState('');
  const [connectMode, setConnectMode] = useState(false);
  const [connectSourceId, setConnectSourceId] = useState('');
  const [scale, setScale] = useState(1);
  const [pan, setPan] = useState({ x: -120, y: -45 });

  const viewportRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<null | { type: 'pan'; startX: number; startY: number } | { type: 'node'; blockId: string; offsetX: number; offsetY: number }>(null);
  const editorRef = useRef<HTMLDivElement | null>(null);
  const titleInputRef = useRef<HTMLInputElement | null>(null);
  const imageInputRef = useRef<HTMLInputElement | null>(null);
  const savedEditorRangeRef = useRef<Range | null>(null);
  const editorLoadedBlockIdRef = useRef<string>('');

  const activeCourse = useMemo(() => courses.find((course) => course.id === activeCourseId) ?? courses[0], [courses, activeCourseId]);
  const activeChapter = useMemo(() => activeCourse?.chapters.find((chapter) => chapter.id === activeChapterId) ?? activeCourse?.chapters[0], [activeCourse, activeChapterId]);
  const selectedBlock = useMemo(() => graph.blocks.find((block) => block.id === selectedBlockId) ?? graph.blocks[0], [graph.blocks, selectedBlockId]);

  useEffect(() => {
    void boot();
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(''), 1600);
    return () => window.clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    if (view !== 'editor' || !selectedBlock) return;
    window.setTimeout(() => {
      if (titleInputRef.current) titleInputRef.current.value = selectedBlock.title;
      if (editorRef.current && editorLoadedBlockIdRef.current !== selectedBlock.id) {
        editorRef.current.innerHTML = selectedBlock.content_html || '';
        editorLoadedBlockIdRef.current = selectedBlock.id;
        saveEditorSelection();
      }
    }, 0);
  }, [view, selectedBlock?.id]);

  async function boot() {
    setLoading(true);
    await repo.init();
    const loadedCourses = await repo.loadCourses();
    const firstCourse = loadedCourses[0];
    const firstChapter = firstCourse?.chapters[0];
    setCourses(loadedCourses);
    setActiveCourseId(firstCourse?.id ?? '');
    setActiveChapterId(firstChapter?.id ?? '');
    if (firstChapter) {
      const loadedGraph = await repo.loadGraph(firstChapter.id);
      setGraph(loadedGraph);
      setSelectedBlockId(loadedGraph.blocks[0]?.id ?? '');
    }
    setStats(await repo.getStats());
    setLoading(false);
  }

  async function refreshAll(nextCourseId = activeCourseId, nextChapterId = activeChapterId, nextSelectedId = selectedBlockId) {
    const loadedCourses = await repo.loadCourses();
    const course = loadedCourses.find((item) => item.id === nextCourseId) ?? loadedCourses[0];
    const chapter = course?.chapters.find((item) => item.id === nextChapterId) ?? course?.chapters[0];
    setCourses(loadedCourses);
    setActiveCourseId(course?.id ?? '');
    setActiveChapterId(chapter?.id ?? '');
    if (chapter) {
      await repo.ensureMainBlock(chapter.id);
      const loadedGraph = await repo.loadGraph(chapter.id);
      setGraph(loadedGraph);
      const selectedExists = loadedGraph.blocks.some((item) => item.id === nextSelectedId);
      setSelectedBlockId(selectedExists ? nextSelectedId : loadedGraph.blocks[0]?.id ?? '');
    } else {
      setGraph({ blocks: [], edges: [] });
      setSelectedBlockId('');
    }
    setStats(await repo.getStats());
  }

  function showMessage(message: string) {
    setToast(message);
  }

  async function selectCourse(course: Course) {
    setView('graph');
    const chapter = course.chapters[0];
    await refreshAll(course.id, chapter?.id ?? '', '');
  }

  async function selectChapter(courseId: string, chapterId: string) {
    setView('graph');
    await refreshAll(courseId, chapterId, '');
  }

  function openModal(nextModal: ModalState) {
    if (!nextModal) return;
    setModal(nextModal);
    setModalInput(nextModal.value);
  }

  async function submitModal() {
    if (!modal) return;
    const value = modalInput.trim();
    if (!value) {
      showMessage('请输入名称');
      return;
    }
    if (modal.type === 'addCourse') {
      const ids = await repo.createCourse(value);
      setModal(null);
      showMessage('已新建课程');
      await refreshAll(ids.courseId, ids.chapterId, '');
      return;
    }
    if (modal.type === 'addChapter') {
      if (!activeCourse) return;
      const chapterId = await repo.createChapter(activeCourse.id, value);
      setModal(null);
      showMessage('已新建章节');
      await refreshAll(activeCourse.id, chapterId, '');
      return;
    }
    if (modal.type === 'renameCourse') {
      await repo.renameCourse(modal.courseId, value);
      setModal(null);
      showMessage('课程名称已修改');
      await refreshAll();
      return;
    }
    if (modal.type === 'renameChapter') {
      await repo.renameChapter(modal.chapterId, value);
      setModal(null);
      showMessage('章节名称已修改');
      await refreshAll();
    }
  }

  async function addBlock() {
    if (!activeChapter) {
      showMessage('请先创建章节');
      return;
    }
    const blockId = await repo.createBlock(activeChapter.id);
    setView('graph');
    await refreshAll(activeCourse.id, activeChapter.id, blockId);
    showMessage('已新建知识块');
  }

  async function setMainBlock(blockId?: string) {
    const targetId = blockId || selectedBlock?.id;
    if (!activeChapter || !targetId) {
      showMessage('请先选择知识块');
      return;
    }
    await repo.setMainBlock(activeChapter.id, targetId);
    await refreshAll(activeCourse.id, activeChapter.id, targetId);
    showMessage('已设为知识结构起点');
  }

  async function deleteBlock() {
    if (!selectedBlock) {
      showMessage('请先选择知识块');
      return;
    }
    const confirmed = window.confirm(`确定删除“${selectedBlock.title}”吗？相关连线也会一起删除。`);
    if (!confirmed) return;
    await repo.deleteBlock(selectedBlock.id);
    await refreshAll(activeCourse.id, activeChapter?.id ?? '', '');
    setView('graph');
    showMessage('已删除知识块');
  }

  async function deleteCourse(course: Course) {
    const confirmed = window.confirm(`确定删除课程“${course.name}”吗？该课程下的所有章节、知识块和连线都会一起删除。`);
    if (!confirmed) return;
    await repo.deleteCourse(course.id);
    setView('graph');
    await refreshAll('', '', '');
    showMessage('已删除课程');
  }

  async function deleteChapter(course: Course, chapterId: string, chapterName: string) {
    const confirmed = window.confirm(`确定删除章节“${chapterName}”吗？该章节下的所有知识块和连线都会一起删除。`);
    if (!confirmed) return;
    await repo.deleteChapter(chapterId);
    setView('graph');
    const remainingChapter = course.chapters.find((chapter) => chapter.id !== chapterId);
    await refreshAll(course.id, remainingChapter?.id ?? '', '');
    showMessage('已删除章节');
  }

  function screenToWorld(clientX: number, clientY: number) {
    const rect = viewportRef.current?.getBoundingClientRect();
    if (!rect) return { x: 0, y: 0 };
    return {
      x: (clientX - rect.left - pan.x) / scale,
      y: (clientY - rect.top - pan.y) / scale
    };
  }

  function startPan(event: MouseEvent<HTMLDivElement>) {
    if ((event.target as HTMLElement).closest('.knowledge-node')) return;
    dragRef.current = { type: 'pan', startX: event.clientX - pan.x, startY: event.clientY - pan.y };
  }

  function startNodeDrag(event: MouseEvent<HTMLElement>, block: KnowledgeBlock) {
    if ((event.target as HTMLElement).closest('.node-menu')) return;
    if (connectMode) return;
    event.stopPropagation();
    const point = screenToWorld(event.clientX, event.clientY);
    dragRef.current = { type: 'node', blockId: block.id, offsetX: point.x - block.x, offsetY: point.y - block.y };
    setSelectedBlockId(block.id);
  }

  async function stopDragging() {
    const currentDrag = dragRef.current;
    dragRef.current = null;
    if (!currentDrag || currentDrag.type !== 'node') return;
    const block = graph.blocks.find((item) => item.id === currentDrag.blockId);
    if (!block) return;
    await repo.updateBlockPosition(block.id, block.x, block.y);
  }

  function onMouseMove(event: MouseEvent<HTMLDivElement>) {
    const drag = dragRef.current;
    if (!drag) return;
    if (drag.type === 'pan') {
      setPan({ x: event.clientX - drag.startX, y: event.clientY - drag.startY });
      return;
    }
    const point = screenToWorld(event.clientX, event.clientY);
    setGraph((current) => ({
      ...current,
      blocks: current.blocks.map((block) =>
        block.id === drag.blockId ? { ...block, x: Math.round(point.x - drag.offsetX), y: Math.round(point.y - drag.offsetY) } : block
      )
    }));
  }

  async function onNodeClick(block: KnowledgeBlock) {
    if (!connectMode) {
      setSelectedBlockId(block.id);
      return;
    }
    if (!connectSourceId) {
      setConnectSourceId(block.id);
      setSelectedBlockId(block.id);
      showMessage('已选择第一个知识块，请点击第二个知识块');
      return;
    }
    if (connectSourceId === block.id) {
      showMessage('不能连接到自己');
      return;
    }
    if (!activeChapter) return;
    const result = await repo.toggleEdge(activeChapter.id, connectSourceId, block.id);
    setConnectMode(false);
    setConnectSourceId('');
    await refreshAll(activeCourse.id, activeChapter.id, block.id);
    showMessage(result === 'created' ? '已创建连线' : '已删除连线');
  }

  function toggleConnectMode() {
    setConnectMode((value) => !value);
    setConnectSourceId('');
  }

  function zoom(delta: number) {
    setScale((value) => Math.min(1.8, Math.max(0.45, Number((value + delta).toFixed(2)))));
  }

  function resetView() {
    setScale(1);
    setPan({ x: -120, y: -45 });
  }

  async function toggleTag(tag: string) {
    if (!selectedBlock) {
      showMessage('请先选择知识块');
      return;
    }
    const nextTags = selectedBlock.tags.includes(tag) ? selectedBlock.tags.filter((item) => item !== tag) : [...selectedBlock.tags, tag];
    await repo.replaceTags(selectedBlock.id, nextTags);
    await refreshAll(activeCourse.id, activeChapter?.id ?? '', selectedBlock.id);
  }

  async function addCustomTag() {
    const tag = customTag.trim();
    if (!tag) return;
    if (!selectedBlock) {
      showMessage('请先选择知识块');
      return;
    }
    const nextTags = Array.from(new Set([...selectedBlock.tags, tag]));
    await repo.replaceTags(selectedBlock.id, nextTags);
    setCustomTag('');
    await refreshAll(activeCourse.id, activeChapter?.id ?? '', selectedBlock.id);
    showMessage('已添加标签');
  }

  function openEditor() {
    if (!selectedBlock) {
      showMessage('请先选择知识块');
      return;
    }
    editorLoadedBlockIdRef.current = '';
    setView('editor');
  }

  async function saveEditor() {
    if (!selectedBlock) return;
    const title = titleInputRef.current?.value.trim() || '未命名知识块';
    const html = editorRef.current?.innerHTML || '';
    await repo.updateBlockContent(selectedBlock.id, title, html);
    await refreshAll(activeCourse.id, activeChapter?.id ?? '', selectedBlock.id);
    showMessage('知识块已保存');
  }

  function execEditorCommand(command: string, value?: string) {
    document.execCommand(command, false, value);
    editorRef.current?.focus();
    saveEditorSelection();
  }

  function saveEditorSelection() {
    const editor = editorRef.current;
    const selection = window.getSelection();
    if (!editor || !selection || selection.rangeCount === 0) return;
    const anchorNode = selection.anchorNode;
    if (anchorNode && editor.contains(anchorNode)) {
      savedEditorRangeRef.current = selection.getRangeAt(0).cloneRange();
    }
  }

  function rangeBelongsToEditor(range: Range, editor: HTMLDivElement) {
    return editor.contains(range.startContainer) && editor.contains(range.endContainer);
  }

  function restoreEditorSelection() {
    const editor = editorRef.current;
    const selection = window.getSelection();
    if (!editor || !selection) return;
    selection.removeAllRanges();
    if (savedEditorRangeRef.current && rangeBelongsToEditor(savedEditorRangeRef.current, editor)) {
      selection.addRange(savedEditorRangeRef.current);
      return;
    }

    const range = document.createRange();
    range.selectNodeContents(editor);
    range.collapse(false);
    selection.addRange(range);
    savedEditorRangeRef.current = range.cloneRange();
  }

  function openImagePicker() {
    saveEditorSelection();
    imageInputRef.current?.click();
  }

  async function fileToDataUrl(file: File): Promise<string> {
    return await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('图片读取失败'));
      reader.onload = () => resolve(String(reader.result || ''));
      reader.readAsDataURL(file);
    });
  }

  function insertImageElement(src: string, alt: string) {
    const editor = editorRef.current;
    if (!editor) {
      showMessage('请先打开知识块编辑页面');
      return false;
    }

    editor.focus();
    restoreEditorSelection();

    const image = document.createElement('img');
    image.src = src;
    image.alt = alt;
    image.loading = 'lazy';
    image.setAttribute('data-local-asset', 'true');
    image.style.maxWidth = '100%';
    image.style.display = 'block';
    image.style.margin = '12px 0';

    const paragraph = document.createElement('p');
    paragraph.appendChild(image);

    const spacer = document.createElement('p');
    spacer.innerHTML = '<br>';

    const selection = window.getSelection();
    const range = selection && selection.rangeCount > 0 ? selection.getRangeAt(0) : null;

    if (range && rangeBelongsToEditor(range, editor)) {
      range.deleteContents();
      range.insertNode(spacer);
      range.insertNode(paragraph);
    } else {
      editor.appendChild(paragraph);
      editor.appendChild(spacer);
    }

    const nextRange = document.createRange();
    nextRange.selectNodeContents(spacer);
    nextRange.collapse(false);
    if (selection) {
      selection.removeAllRanges();
      selection.addRange(nextRange);
    }
    savedEditorRangeRef.current = nextRange.cloneRange();
    return true;
  }

  async function insertImage(file: File) {
    if (!file.type.startsWith('image/')) {
      showMessage('请选择图片文件');
      return;
    }

    if (file.size > 8 * 1024 * 1024) {
      const confirmed = window.confirm('这张图片超过 8MB，保存和打开可能变慢。仍然要插入吗？');
      if (!confirmed) return;
    }

    try {
      showMessage('正在保存图片...');
      const dataUrl = await fileToDataUrl(file);
      if (!dataUrl.startsWith('data:image/')) {
        showMessage('图片格式不支持');
        return;
      }

      const localPath = await invoke<string>('save_image_asset', {
        dataUrl,
        originalName: file.name || 'image'
      });

      const assetSrc = convertFileSrc(localPath);
      const inserted = insertImageElement(assetSrc, file.name || 'image');
      if (!inserted) return;

      const currentTitle = titleInputRef.current?.value.trim() || selectedBlock?.title || '未命名知识块';
      const currentHtml = editorRef.current?.innerHTML || '';
      if (selectedBlock) {
        await repo.updateBlockContent(selectedBlock.id, currentTitle, currentHtml);
        await refreshAll(activeCourse.id, activeChapter?.id ?? '', selectedBlock.id);
      }
      showMessage('图片已插入并保存');
    } catch (error) {
      console.error(error);
      showMessage('图片保存失败，请换一张图片再试');
    }
  }

  function renderEdge(edge: Edge) {
    const source = graph.blocks.find((block) => block.id === edge.source_id);
    const target = graph.blocks.find((block) => block.id === edge.target_id);
    if (!source || !target) return null;
    const sx = source.x + 105;
    const sy = source.y + 63;
    const tx = target.x + 105;
    const ty = target.y + 63;
    const dx = Math.abs(tx - sx) * 0.45;
    const active = edge.source_id === selectedBlock?.id || edge.target_id === selectedBlock?.id;
    return <path key={edge.id} className={`edge-path ${active ? 'active' : ''}`} d={`M ${sx} ${sy} C ${sx + dx} ${sy}, ${tx - dx} ${ty}, ${tx} ${ty}`} />;
  }

  if (loading) {
    return <div className="loading-screen">正在打开知识结构管理器...</div>;
  }

  return (
    <main className="app-shell">
      <header className="topbar">
        <div className="brand">
          <div className="brand-logo">知</div>
          <div>
            <div className="brand-title">知识结构管理器</div>
            <div className="brand-subtitle">Portable SQLite Edition</div>
          </div>
        </div>
      </header>

      <aside className="sidebar">
        <div className="panel-header">
          <div className="panel-title">📚 当前课程</div>
        </div>
        <div className="sidebar-actions">
          <button className="btn btn-primary" onClick={() => openModal({ type: 'addCourse', title: '新建课程', value: '', hint: '新课程会自动创建一个默认章节。' })}>＋ 新建课程</button>
          <button className="btn btn-soft" onClick={() => openModal({ type: 'addChapter', title: '新建章节', value: '', hint: '章节会创建在当前选中的课程下。' })}>＋ 新建章节</button>
        </div>

        <div className="course-list">
          {courses.map((course) => (
            <div className="course-item" key={course.id}>
              <div className={`course-head ${course.id === activeCourse?.id ? 'active' : ''}`} onClick={() => void selectCourse(course)}>
                <div className="course-name-wrap">
                  <span className="course-dot" />
                  <span className="course-name" onDoubleClick={(event) => { event.stopPropagation(); openModal({ type: 'renameCourse', title: '重命名课程', value: course.name, hint: '课程名称可以随时修改。', courseId: course.id }); }}>{course.name}</span>
                </div>
                <div className="course-actions">
                  <button className="mini-edit" title="重命名课程" onClick={(event) => { event.stopPropagation(); openModal({ type: 'renameCourse', title: '重命名课程', value: course.name, hint: '课程名称可以随时修改。', courseId: course.id }); }}>✎</button>
                  <button className="mini-edit mini-delete" title="删除课程" onClick={(event) => { event.stopPropagation(); void deleteCourse(course); }}>🗑</button>
                </div>
              </div>
              <div className="chapter-list">
                {course.chapters.map((chapter) => (
                  <div className={`chapter-item ${chapter.id === activeChapter?.id ? 'active' : ''}`} key={chapter.id} onClick={(event) => { event.stopPropagation(); void selectChapter(course.id, chapter.id); }}>
                    <span className="chapter-name" onDoubleClick={(event) => { event.stopPropagation(); openModal({ type: 'renameChapter', title: '重命名章节', value: chapter.name, hint: '章节名称可以随时修改。', chapterId: chapter.id }); }}>{chapter.name}</span>
                    <div className="chapter-actions">
                      <span className="chapter-count">{course.id === activeCourse?.id && chapter.id === activeChapter?.id ? graph.blocks.length : ''}</span>
                      <button className="mini-edit" title="重命名章节" onClick={(event) => { event.stopPropagation(); openModal({ type: 'renameChapter', title: '重命名章节', value: chapter.name, hint: '章节名称可以随时修改。', chapterId: chapter.id }); }}>✎</button>
                      <button className="mini-edit mini-delete" title="删除章节" onClick={(event) => { event.stopPropagation(); void deleteChapter(course, chapter.id, chapter.name); }}>🗑</button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </aside>

      <section className="workspace-card">
        <div className="workspace-header">
          <div className="workspace-title">
            <span className="status-dot" />
            <span className="workspace-title-text">{view === 'editor' && selectedBlock ? `正在编辑：${selectedBlock.title}` : `${activeCourse?.name ?? ''} / ${activeChapter?.name ?? ''} · 知识结构图`}</span>
          </div>
          <div className="workspace-actions">
            <div className="view-switch">
              <button className={view === 'graph' ? 'active' : ''} onClick={() => setView('graph')}>结构图</button>
              <button className={view === 'editor' ? 'active' : ''} onClick={openEditor}>知识块编辑</button>
            </div>
            <button className="btn btn-primary" onClick={() => void addBlock()}>＋ 新建知识块</button>
            <button className={`btn ${connectMode ? 'btn-primary' : ''}`} onClick={toggleConnectMode}>{connectMode ? '退出连线' : '自由连线'}</button>
            <button className="btn" onClick={() => void setMainBlock()}>设为起点</button>
            <button className="btn btn-icon" onClick={() => zoom(-0.1)}>－</button>
            <span className="zoom-pill">{Math.round(scale * 100)}%</span>
            <button className="btn btn-icon" onClick={() => zoom(0.1)}>＋</button>
            <button className="btn" onClick={resetView}>重置</button>
          </div>
        </div>

        {view === 'graph' ? (
          <div
            className="canvas-viewport"
            ref={viewportRef}
            onMouseDown={startPan}
            onMouseMove={onMouseMove}
            onMouseUp={() => void stopDragging()}
            onMouseLeave={() => void stopDragging()}
            onWheel={(event) => {
              event.preventDefault();
              zoom(event.deltaY > 0 ? -0.06 : 0.06);
            }}
          >
            <div className="graph-world" style={{ transform: `translate(${pan.x}px, ${pan.y}px) scale(${scale})` }}>
              <svg className="edges" viewBox="0 0 1800 1200">
                {graph.edges.map(renderEdge)}
              </svg>
              <div className="nodes-layer">
                {graph.blocks.map((block) => (
                  <article
                    key={block.id}
                    className={`knowledge-node ${block.is_main ? 'main-node' : ''} ${block.id === selectedBlock?.id ? 'selected' : ''}`}
                    style={{ left: block.x, top: block.y }}
                    onMouseDown={(event) => startNodeDrag(event, block)}
                    onClick={(event) => { event.stopPropagation(); void onNodeClick(block); }}
                  >
                    {block.is_main ? <div className="crown" title="知识结构起点">♛</div> : null}
                    <div className="node-top">
                      <div className="node-title">{block.title}</div>
                      <button className="node-menu" onClick={(event) => { event.stopPropagation(); void setMainBlock(block.id); }}>⋯</button>
                    </div>
                    <div className="node-tags">
                      {block.tags.length ? block.tags.map((tag) => <TagChip key={tag} tag={tag} />) : <TagChip tag="未添加标签" />}
                    </div>
                    <div className="node-content-preview">{plainText(block.content_html) || '点击选中后，右侧“开始学习”进入编辑页面。'}</div>
                    <div className="node-foot"><span>{block.is_main ? '起点' : '知识块'}</span><span>拖动可移动</span></div>
                  </article>
                ))}
              </div>
            </div>
            {graph.blocks.length === 0 ? (
              <div className="empty-state">
                <h3>这个章节还没有知识块</h3>
                <p>先创建一个主知识块，再继续扩展公式、例题和拓展知识。</p>
                <button className="btn btn-primary" onClick={() => void addBlock()}>＋ 创建第一个知识块</button>
              </div>
            ) : null}
            <div className="floating-tip">{connectMode ? '连线模式：点击两个知识块。已有连线会删除，没有连线会创建。' : '🖱️ 滚轮缩放 · 左键拖动画布 · 拖动知识块移动 · 点击知识块选择'}</div>
          </div>
        ) : (
          <div className="editor-page active">
            <div className="editor-shell">
              <div className="editor-top">
                <div>
                  <input ref={titleInputRef} className="title-input" defaultValue={selectedBlock?.title ?? ''} placeholder="知识块标题" />
                  <div className="editor-meta">
                    {selectedBlock?.tags.length ? selectedBlock.tags.map((tag) => <TagChip key={tag} tag={tag} />) : <TagChip tag="未添加标签" />}
                  </div>
                </div>
                <div className="btn-row">
                  <button className="btn" onClick={() => setView('graph')}>返回结构图</button>
                  <button className="btn btn-primary" onClick={() => void saveEditor()}>保存文本</button>
                </div>
              </div>
              <div className="editor-toolbar">
                <button className="tool-btn" onClick={() => execEditorCommand('bold')}>B</button>
                <button className="tool-btn" onClick={() => execEditorCommand('italic')}><i>I</i></button>
                <button className="tool-btn" onClick={() => execEditorCommand('underline')}><u>U</u></button>
                <button className="tool-btn" onClick={() => execEditorCommand('insertUnorderedList')}>• 列表</button>
                <button className="tool-btn" onClick={() => execEditorCommand('formatBlock', 'h2')}>标题</button>
                <button className="tool-btn" onClick={() => execEditorCommand('formatBlock', 'blockquote')}>引用</button>
                <button type="button" className="tool-btn" onMouseDown={(event) => { event.preventDefault(); saveEditorSelection(); }} onClick={openImagePicker}>插入图片</button>
                <input ref={imageInputRef} type="file" hidden accept="image/*" onChange={(event) => { const file = event.target.files?.[0]; if (file) void insertImage(file); event.currentTarget.value = ''; }} />
                <span className="small-note">内容保存到本地 SQLite 数据库。</span>
              </div>
              <div
                ref={editorRef}
                className="rich-editor"
                contentEditable
                suppressContentEditableWarning
                onMouseUp={saveEditorSelection}
                onKeyUp={saveEditorSelection}
                onFocus={saveEditorSelection}
                onInput={saveEditorSelection}
                onPaste={(event) => {
                  const imageItem = Array.from(event.clipboardData.items).find((item) => item.type.startsWith('image/'));
                  if (!imageItem) return;
                  event.preventDefault();
                  const file = imageItem.getAsFile();
                  if (file) void insertImage(file);
                }}
              />
              <div className="editor-bottom">
                <div className="small-note">快捷键 Ctrl / Cmd + S 可以保存当前知识块。</div>
                <div className="btn-row">
                  <button className="btn" onClick={() => { if (window.confirm('确定清空当前内容吗？') && editorRef.current) editorRef.current.innerHTML = ''; }}>清空内容</button>
                  <button className="btn btn-primary" onClick={() => void saveEditor()}>保存文本</button>
                </div>
              </div>
            </div>
          </div>
        )}
      </section>

      <aside className="right-panel">
        <div className="panel-header">
          <div className="panel-title">📊 学习面板</div>
        </div>
        <div className="right-content">
          <div className="stats-grid">
            <div className="stat-card"><div><div className="stat-label">课程数量</div><div className="small-note">已创建课程</div></div><div className="stat-value">{stats.courseCount}</div></div>
            <div className="stat-card"><div><div className="stat-label">章节数量</div><div className="small-note">全部课程章节</div></div><div className="stat-value">{stats.chapterCount}</div></div>
            <div className="stat-card"><div><div className="stat-label">学习天数</div><div className="small-note">从首次新建开始累加</div></div><div className="stat-value">{stats.learningDays}</div></div>
          </div>

          <section className="right-section">
            <div className="right-section-title">当前选中知识块</div>
            <div className="selected-card">
              <div className="selected-title">{selectedBlock?.title ?? '未选择知识块'}</div>
              <div className="selected-desc">{selectedBlock ? plainText(selectedBlock.content_html) || '这个知识块还没有内容。' : '点击一个知识块后，可以在这里编辑标签；点击“开始学习”进入富文本编辑页面。'}</div>
            </div>
          </section>

          <section className="right-section">
            <div className="right-section-title">编辑 / 修改标签</div>
            <div className="tag-manager">
              <div className="tag-options">
                {DEFAULT_TAGS.map((tag) => <TagChip key={tag} tag={tag} active={!!selectedBlock?.tags.includes(tag)} onClick={() => void toggleTag(tag)} />)}
                {selectedBlock?.tags.filter((tag) => !DEFAULT_TAGS.includes(tag)).map((tag) => <TagChip key={tag} tag={`${tag} ×`} active onClick={() => void toggleTag(tag)} />)}
              </div>
              <div className="custom-tag-row">
                <input className="input" value={customTag} onChange={(event) => setCustomTag(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter') void addCustomTag(); }} placeholder="输入自定义标签" />
                <button className="btn btn-soft" onClick={() => void addCustomTag()}>添加</button>
              </div>
            </div>
          </section>
        </div>
        <div className="right-bottom">
          <button className="btn btn-primary start-btn" onClick={openEditor}>开始学习</button>
          <button className="btn btn-danger" onClick={() => void deleteBlock()}>删除选中知识块</button>
        </div>
      </aside>

      {modal ? (
        <div className="modal-mask" onClick={(event) => { if (event.target === event.currentTarget) setModal(null); }}>
          <div className="modal">
            <div className="modal-head">{modal.title}</div>
            <div className="modal-body">
              <input className="input" autoFocus value={modalInput} onChange={(event) => setModalInput(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter') void submitModal(); if (event.key === 'Escape') setModal(null); }} />
              <div className="small-note">{modal.hint}</div>
            </div>
            <div className="modal-foot">
              <button className="btn" onClick={() => setModal(null)}>取消</button>
              <button className="btn btn-primary" onClick={() => void submitModal()}>确定</button>
            </div>
          </div>
        </div>
      ) : null}

      <div className={`toast ${toast ? 'show' : ''}`}>{toast}</div>
    </main>
  );
}
