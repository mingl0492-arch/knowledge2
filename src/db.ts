import { invoke } from '@tauri-apps/api/core';
import type { Chapter, Course, Edge, GraphData, KnowledgeBlock, Stats } from './types';


function nowIso() {
  return new Date().toISOString();
}

function todayKey() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

function id(prefix: string) {
  return `${prefix}_${Math.random().toString(36).slice(2, 9)}${Date.now().toString(36).slice(-5)}`;
}

async function execute(sql: string, params: unknown[] = []) {
  return invoke<number>('db_execute', { sql, params });
}

async function select<T>(sql: string, params: unknown[] = []) {
  return invoke<T[]>('db_select', { sql, params });
}

async function getMeta(key: string) {
  const rows = await select<{ value: string }>('SELECT value FROM app_meta WHERE key = ?', [key]);
  return rows[0]?.value ?? null;
}

async function setMeta(key: string, value: string) {
  await execute('INSERT INTO app_meta (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value', [key, value]);
}

async function insertTag(blockId: string, tag: string) {
  await execute('INSERT OR IGNORE INTO block_tags (block_id, tag, created_at) VALUES (?, ?, ?)', [blockId, tag, nowIso()]);
}

export const repo = {
  async init() {
    const createdDate = await getMeta('created_date');
    if (!createdDate) await setMeta('created_date', todayKey());

    const courses = await select<{ count: number }>('SELECT COUNT(*) as count FROM courses');
    const starterCreated = await getMeta('starter_created');
    if ((courses[0]?.count ?? 0) === 0 && !starterCreated) {
      await this.createStarterData();
      await setMeta('starter_created', '1');
    }
  },

  async createStarterData() {
    const created = nowIso();
    const courseId = 'course_math';
    const chapterId = 'chapter_limit';
    const blocks: KnowledgeBlock[] = [
      {
        id: 'node_limit',
        chapter_id: chapterId,
        title: '极限思想',
        content_html: '<h2>极限思想</h2><p>极限的关键不是“算出某一点的值”，而是观察变量在无限接近某个位置时，函数整体趋势是否稳定靠近某个确定结果。</p>',
        x: 500,
        y: 260,
        is_main: 1,
        created_at: created,
        updated_at: created,
        tags: ['核心概念']
      },
      {
        id: 'node_func',
        chapter_id: chapterId,
        title: '函数定义',
        content_html: '<p>函数描述两个变量集合之间的对应关系，是极限、导数和积分的基础。</p>',
        x: 165,
        y: 170,
        is_main: 0,
        created_at: created,
        updated_at: created,
        tags: ['核心概念']
      },
      {
        id: 'node_infinitesimal',
        chapter_id: chapterId,
        title: '无穷小与无穷大',
        content_html: '<p>无穷小和无穷大是理解极限运算时非常重要的辅助概念。</p>',
        x: 820,
        y: 165,
        is_main: 0,
        created_at: created,
        updated_at: created,
        tags: ['拓展知识']
      },
      {
        id: 'node_left_right',
        chapter_id: chapterId,
        title: '左右极限',
        content_html: '<p>当左极限与右极限都存在且相等时，该点极限存在。</p>',
        x: 165,
        y: 455,
        is_main: 0,
        created_at: created,
        updated_at: created,
        tags: ['公式记忆']
      },
      {
        id: 'node_example',
        chapter_id: chapterId,
        title: '分式极限例题',
        content_html: '<p>常见处理方式：因式分解、约分、等价无穷小替换。</p>',
        x: 840,
        y: 455,
        is_main: 0,
        created_at: created,
        updated_at: created,
        tags: ['例题']
      }
    ];

    await execute('INSERT INTO courses (id, name, sort_order, created_at, updated_at) VALUES (?, ?, ?, ?, ?)', [courseId, '高等数学', 1, created, created]);
    await execute('INSERT INTO chapters (id, course_id, name, sort_order, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)', [chapterId, courseId, '01 函数与极限', 1, created, created]);
    await execute('INSERT INTO chapters (id, course_id, name, sort_order, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)', ['chapter_derivative', courseId, '02 导数与微分', 2, created, created]);

    for (const block of blocks) {
      await execute(
        'INSERT INTO knowledge_blocks (id, chapter_id, title, content_html, x, y, is_main, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
        [block.id, block.chapter_id, block.title, block.content_html, block.x, block.y, block.is_main, created, created]
      );
      for (const tag of block.tags) await insertTag(block.id, tag);
    }

    const edges = [
      ['edge_1', 'node_limit', 'node_func'],
      ['edge_2', 'node_limit', 'node_infinitesimal'],
      ['edge_3', 'node_limit', 'node_left_right'],
      ['edge_4', 'node_limit', 'node_example']
    ];
    for (const [edgeId, sourceId, targetId] of edges) {
      await execute('INSERT INTO edges (id, chapter_id, source_id, target_id, created_at) VALUES (?, ?, ?, ?, ?)', [edgeId, chapterId, sourceId, targetId, created]);
    }
  },

  async loadCourses(): Promise<Course[]> {
    const courses = await select<Omit<Course, 'chapters'>>('SELECT * FROM courses ORDER BY sort_order ASC, created_at ASC');
    const chapters = await select<Chapter>('SELECT * FROM chapters ORDER BY sort_order ASC, created_at ASC');
    return courses.map((course) => ({
      ...course,
      chapters: chapters.filter((chapter) => chapter.course_id === course.id)
    }));
  },

  async loadGraph(chapterId: string): Promise<GraphData> {
    const blocks = await select<Omit<KnowledgeBlock, 'tags'>>('SELECT * FROM knowledge_blocks WHERE chapter_id = ? ORDER BY is_main DESC, created_at ASC', [chapterId]);
    const tags = await select<{ block_id: string; tag: string }>('SELECT block_id, tag FROM block_tags WHERE block_id IN (SELECT id FROM knowledge_blocks WHERE chapter_id = ?) ORDER BY created_at ASC', [chapterId]);
    const edges = await select<Edge>('SELECT * FROM edges WHERE chapter_id = ? ORDER BY created_at ASC', [chapterId]);
    const blocksWithTags = blocks.map((block) => ({
      ...block,
      tags: tags.filter((tag) => tag.block_id === block.id).map((tag) => tag.tag)
    }));
    return { blocks: blocksWithTags, edges };
  },

  async createCourse(name: string) {
    const created = nowIso();
    const courseId = id('course');
    const chapterId = id('chapter');
    const orderRows = await select<{ max_order: number }>('SELECT COALESCE(MAX(sort_order), 0) as max_order FROM courses');
    await execute('INSERT INTO courses (id, name, sort_order, created_at, updated_at) VALUES (?, ?, ?, ?, ?)', [courseId, name, (orderRows[0]?.max_order ?? 0) + 1, created, created]);
    await execute('INSERT INTO chapters (id, course_id, name, sort_order, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)', [chapterId, courseId, '默认章节', 1, created, created]);
    return { courseId, chapterId };
  },

  async renameCourse(courseId: string, name: string) {
    await execute('UPDATE courses SET name = ?, updated_at = ? WHERE id = ?', [name, nowIso(), courseId]);
  },

  async deleteCourse(courseId: string) {
    await execute('DELETE FROM courses WHERE id = ?', [courseId]);
  },

  async createChapter(courseId: string, name: string) {
    const created = nowIso();
    const chapterId = id('chapter');
    const orderRows = await select<{ max_order: number }>('SELECT COALESCE(MAX(sort_order), 0) as max_order FROM chapters WHERE course_id = ?', [courseId]);
    await execute('INSERT INTO chapters (id, course_id, name, sort_order, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)', [chapterId, courseId, name, (orderRows[0]?.max_order ?? 0) + 1, created, created]);
    return chapterId;
  },

  async renameChapter(chapterId: string, name: string) {
    await execute('UPDATE chapters SET name = ?, updated_at = ? WHERE id = ?', [name, nowIso(), chapterId]);
  },

  async deleteChapter(chapterId: string) {
    await execute('DELETE FROM chapters WHERE id = ?', [chapterId]);
  },

  async createBlock(chapterId: string, title = '新知识块') {
    const created = nowIso();
    const countRows = await select<{ count: number }>('SELECT COUNT(*) as count FROM knowledge_blocks WHERE chapter_id = ?', [chapterId]);
    const isMain = (countRows[0]?.count ?? 0) === 0 ? 1 : 0;
    const blockId = id('node');
    if (isMain) {
      await execute('UPDATE knowledge_blocks SET is_main = 0 WHERE chapter_id = ?', [chapterId]);
    }
    await execute(
      'INSERT INTO knowledge_blocks (id, chapter_id, title, content_html, x, y, is_main, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
      [blockId, chapterId, isMain ? '主知识块' : title, '', 400 + Math.round(Math.random() * 260), 220 + Math.round(Math.random() * 230), isMain, created, created]
    );
    if (isMain) await insertTag(blockId, '核心概念');
    return blockId;
  },

  async updateBlockPosition(blockId: string, x: number, y: number) {
    await execute('UPDATE knowledge_blocks SET x = ?, y = ?, updated_at = ? WHERE id = ?', [x, y, nowIso(), blockId]);
  },

  async updateBlockContent(blockId: string, title: string, contentHtml: string) {
    await execute('UPDATE knowledge_blocks SET title = ?, content_html = ?, updated_at = ? WHERE id = ?', [title || '未命名知识块', contentHtml, nowIso(), blockId]);
  },

  async replaceTags(blockId: string, tags: string[]) {
    await execute('DELETE FROM block_tags WHERE block_id = ?', [blockId]);
    for (const tag of Array.from(new Set(tags.map((item) => item.trim()).filter(Boolean)))) {
      await insertTag(blockId, tag);
    }
  },

  async setMainBlock(chapterId: string, blockId: string) {
    await execute('UPDATE knowledge_blocks SET is_main = 0 WHERE chapter_id = ?', [chapterId]);
    await execute('UPDATE knowledge_blocks SET is_main = 1, updated_at = ? WHERE id = ?', [nowIso(), blockId]);
  },

  async toggleEdge(chapterId: string, sourceId: string, targetId: string) {
    const existing = await select<Edge>(
      'SELECT * FROM edges WHERE chapter_id = ? AND ((source_id = ? AND target_id = ?) OR (source_id = ? AND target_id = ?)) LIMIT 1',
      [chapterId, sourceId, targetId, targetId, sourceId]
    );
    if (existing[0]) {
      await execute('DELETE FROM edges WHERE id = ?', [existing[0].id]);
      return 'deleted' as const;
    }
    await execute('INSERT INTO edges (id, chapter_id, source_id, target_id, created_at) VALUES (?, ?, ?, ?, ?)', [id('edge'), chapterId, sourceId, targetId, nowIso()]);
    return 'created' as const;
  },

  async deleteBlock(blockId: string) {
    await execute('DELETE FROM knowledge_blocks WHERE id = ?', [blockId]);
  },

  async ensureMainBlock(chapterId: string) {
    const mainRows = await select<{ count: number }>('SELECT COUNT(*) as count FROM knowledge_blocks WHERE chapter_id = ? AND is_main = 1', [chapterId]);
    if ((mainRows[0]?.count ?? 0) > 0) return;
    const firstRows = await select<{ id: string }>('SELECT id FROM knowledge_blocks WHERE chapter_id = ? ORDER BY created_at ASC LIMIT 1', [chapterId]);
    if (firstRows[0]) await this.setMainBlock(chapterId, firstRows[0].id);
  },

  async getStats(): Promise<Stats> {
    const courseRows = await select<{ count: number }>('SELECT COUNT(*) as count FROM courses');
    const chapterRows = await select<{ count: number }>('SELECT COUNT(*) as count FROM chapters');
    const createdDate = (await getMeta('created_date')) ?? todayKey();
    const created = new Date(`${createdDate}T00:00:00`);
    const now = new Date(`${todayKey()}T00:00:00`);
    const learningDays = Math.max(1, Math.floor((now.getTime() - created.getTime()) / 86400000) + 1);
    return {
      courseCount: courseRows[0]?.count ?? 0,
      chapterCount: chapterRows[0]?.count ?? 0,
      learningDays
    };
  }
};
