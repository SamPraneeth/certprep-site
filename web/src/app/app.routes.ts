import { Routes } from '@angular/router';
import { ExamDayPage } from './pages/exam-day/exam-day';
import { ExamHub } from './pages/exam-hub/exam-hub';
import { ExamList } from './pages/exam-list/exam-list';
import { MyResults } from './pages/my-results/my-results';
import { NotFound } from './pages/not-found/not-found';
import { Practice } from './pages/practice/practice';
import { Results } from './pages/results/results';
import { SignIn } from './pages/sign-in/sign-in';
import { SignUp } from './pages/sign-up/sign-up';
import { TakeExam } from './pages/take-exam/take-exam';

export const routes: Routes = [
  { path: '', component: ExamList, title: 'CertPath · Free certification practice' },
  { path: 'exams/:examId', component: ExamHub, title: 'CertPath · Exam' },
  { path: 'exams/:examId/sets/:setId', component: TakeExam, title: 'CertPath · Mock exam' },
  { path: 'exams/:examId/practice/:domainId', component: Practice, title: 'CertPath · Practice this domain' },
  { path: 'results', component: MyResults, title: 'CertPath · Your results' },
  { path: 'results/:attemptId', component: Results, title: 'CertPath · Your results' },
  { path: 'exam-day', component: ExamDayPage, title: 'CertPath · Exam day' },
  { path: 'sign-in', component: SignIn, title: 'CertPath · Sign in' },
  { path: 'sign-up', component: SignUp, title: 'CertPath · Create an account' },
  { path: '**', component: NotFound, title: 'CertPath · Page not found' },
];
