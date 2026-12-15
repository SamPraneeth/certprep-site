import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { Attempt, AttemptRequest, CheckResult, Exam, ExamDay, Question, SetQuestions } from './models';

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

  /** The caller's own results across every exam (account, or this guest browser). */
  myAttempts(): Observable<Attempt[]> {
    return this.http.get<Attempt[]>(`${this.base}/attempts`);
  }

  attempts(examId: string): Observable<Attempt[]> {
    return this.http.get<Attempt[]>(`${this.base}/attempts`, { params: new HttpParams().set('examId', examId) });
  }

  examDay(examId?: string): Observable<ExamDay> {
    const params = examId ? new HttpParams().set('examId', examId) : undefined;
    return this.http.get<ExamDay>(`${this.base}/exam-day`, { params });
  }
}
