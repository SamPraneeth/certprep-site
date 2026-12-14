import { Routes } from '@angular/router';
import { ArticlePage } from './pages/article/article';
import { ExamDayPage } from './pages/exam-day/exam-day';
import { ExamHub } from './pages/exam-hub/exam-hub';
import { ExamList } from './pages/exam-list/exam-list';
import { Examples } from './pages/examples/examples';
import { KnowledgeBase } from './pages/knowledge-base/knowledge-base';
import { NotFound } from './pages/not-found/not-found';
import { Practice } from './pages/practice/practice';
import { Results } from './pages/results/results';
import { StudyGuide } from './pages/study-guide/study-guide';
import { TakeExam } from './pages/take-exam/take-exam';

export const routes: Routes = [
  { path: '', component: ExamList, title: 'CertPath · Free certification practice' },
  { path: 'exams/:examId', component: ExamHub, title: 'CertPath · Exam' },
  { path: 'exams/:examId/sets/:setId', component: TakeExam, title: 'CertPath · Mock exam' },
  { path: 'exams/:examId/practice/:domainId', component: Practice, title: 'CertPath · Practice this domain' },
  { path: 'exams/:examId/study', component: StudyGuide, title: 'CertPath · Study guide' },
  { path: 'exams/:examId/articles', component: KnowledgeBase, title: 'CertPath · Knowledge base' },
  { path: 'articles/:articleId', component: ArticlePage, title: 'CertPath · Article' },
  { path: 'exams/:examId/examples', component: Examples, title: 'CertPath · Worked examples' },
  { path: 'results/:attemptId', component: Results, title: 'CertPath · Your results' },
  { path: 'exam-day', component: ExamDayPage, title: 'CertPath · Exam day' },
  { path: '**', component: NotFound, title: 'CertPath · Page not found' },
];
