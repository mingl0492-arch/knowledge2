export type Course = {
  id: string;
  name: string;
  sort_order: number;
  created_at: string;
  updated_at: string;
  chapters: Chapter[];
};

export type Chapter = {
  id: string;
  course_id: string;
  name: string;
  sort_order: number;
  created_at: string;
  updated_at: string;
};

export type KnowledgeBlock = {
  id: string;
  chapter_id: string;
  title: string;
  content_html: string;
  x: number;
  y: number;
  is_main: number;
  created_at: string;
  updated_at: string;
  tags: string[];
};

export type Edge = {
  id: string;
  chapter_id: string;
  source_id: string;
  target_id: string;
  created_at: string;
};

export type GraphData = {
  blocks: KnowledgeBlock[];
  edges: Edge[];
};

export type Stats = {
  courseCount: number;
  chapterCount: number;
  learningDays: number;
};
