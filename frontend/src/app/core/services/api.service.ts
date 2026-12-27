import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import {
  AgentDto,
  ModelsResponse,
  PipelineDto,
  RunDetailDto,
  RunSummaryDto,
} from '../models/api.models';

@Injectable({ providedIn: 'root' })
export class ApiService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = '/api';

  listAgents(): Observable<AgentDto[]> {
    return this.http.get<AgentDto[]>(`${this.baseUrl}/agents`);
  }

  listPipelines(): Observable<PipelineDto[]> {
    return this.http.get<PipelineDto[]>(`${this.baseUrl}/pipelines`);
  }

  listModels(): Observable<ModelsResponse> {
    return this.http.get<ModelsResponse>(`${this.baseUrl}/models`);
  }

  listRuns(): Observable<RunSummaryDto[]> {
    return this.http.get<RunSummaryDto[]>(`${this.baseUrl}/runs`);
  }

  getRun(id: string): Observable<RunDetailDto> {
    return this.http.get<RunDetailDto>(`${this.baseUrl}/runs/${encodeURIComponent(id)}`);
  }
}
