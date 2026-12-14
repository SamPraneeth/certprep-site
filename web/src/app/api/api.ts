import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import {
  Article, ArticleSummary, Attempt, AttemptRequest, CheckResult, Exam, ExamDay, Question, SetQuestions, WorkedExample,
} from './models';

/** Every call goes to the Spring Boot API. In development, /api is proxied to http://localhost:8080. */
@Injectable({ providedIn: 'root' })
export class Api {
  private readonly http = inject(HttpClient);
  private readonly base = '/api';

  exams(): Observable<Exam[]> {
    return this.http.get<Exam[]>(`${this.base}/exams`);
  }

  exam(examId: string): Observable<Exam> {
    return this.http.get<Exam>(`${this.base}/exams/${encodeURIComponent(examId)}`);
  }

  setQuestions(examId: string, setId: string): Observable<SetQuestions> {
    return this.http.get<SetQuestions>(
      `${this.base}/exams/${encodeURIComponent(examId)}/sets/${encodeURIComponent(setId)}/questions`);
  }

  practice(examId: string, domainId: string, count = 10): Observable<Question[]> {
    return this.http.get<Question[]>(
      `${this.base}/exams/${encodeURIComponent(examId)}/domains/${encodeURIComponent(domainId)}/practice`,
      { params: new HttpParams().set('count', count) });
  }

  check(questionId: string, choiceIds: string[]): Observable<CheckResult> {
    return this.http.post<CheckResult>(`${this.base}/questions/${encodeURIComponent(questionId)}/check`, { choiceIds });
  }

  saveAttempt(request: AttemptRequest): Observable<Attempt> {
    return this.http.post<Attempt>(`${this.base}/attempts`, request);
  }

  attempt(id: string | number): Observable<Attempt> {
    return this.http.get<Attempt>(`${this.base}/attempts/${encodeURIComponent(String(id))}`);
  }

  attempts(examId: string): Observable<Attempt[]> {
    return this.http.get<Attempt[]>(`${this.base}/attempts`, { params: new HttpParams().set('examId', examId) });
  }

  examDay(examId?: string): Observable<ExamDay> {
    const params = examId ? new HttpParams().set('examId', examId) : undefined;
    return this.http.get<ExamDay>(`${this.base}/exam-day`, { params });
  }

  articles(examId: string, domainId?: string): Observable<ArticleSummary[]> {
    const params = domainId ? new HttpParams().set('domain', domainId) : undefined;
    return this.http.get<ArticleSummary[]>(`${this.base}/exams/${encodeURIComponent(examId)}/articles`, { params });
  }

  article(articleId: string): Observable<Article> {
    return this.http.get<Article>(`${this.base}/articles/${encodeURIComponent(articleId)}`);
  }

  examples(examId: string): Observable<WorkedExample[]> {
    return this.http.get<WorkedExample[]>(`${this.base}/exams/${encodeURIComponent(examId)}/examples`);
  }
}
