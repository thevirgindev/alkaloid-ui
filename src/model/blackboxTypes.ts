export type WorkspaceCanvasMode = 'chat' | 'blackbox';

export type BlackboxTab =
  | 'dashboard'
  | 'tasks'
  | 'traffic'
  | 'findings'
  | 'approvals'
  | 'automation'
  | 'logs';

export type TaskStatus = 'running' | 'paused' | 'completed' | 'failed';

export type TaskDetailTab =
  | 'sessions'
  | 'overview'
  | 'graph'
  | 'broadcast'
  | 'findings'
  | 'retests'
  | 'test-assets'
  | 'credentials'
  | 'asset-coverage'
  | 'interception-approval'
  | 'report';

export type WorkerSessionStatus = 'exploring' | 'blocked' | 'paused' | 'done';

export interface TaskWorkerSession {
  id: string;
  label: string;
  role: string;
  summary: string;
  status: WorkerSessionStatus;
  startedAt: string;
  iterations: number;
}

export type GraphNodeKind =
  | 'start'
  | 'goal'
  | 'intent'
  | 'fact'
  | 'vulnerability'
  | 'hint'
  | 'digest';

export type GraphEdgeKind = 'spawns' | 'intent-chain' | 'yields' | 'proves';

export interface ExplorationNode {
  id: string;
  kind: GraphNodeKind;
  title: string;
  summary: string;
  detail: string;
  x: number;
  y: number;
  timestamp: string;
  status?: 'active' | 'verified' | 'blocked';
}

export interface ExplorationEdge {
  id: string;
  from: string;
  to: string;
  kind: GraphEdgeKind;
}

export interface ExplorationGraph {
  nodes: ExplorationNode[];
  edges: ExplorationEdge[];
}

export interface TaskBroadcastEntry {
  id: string;
  agent: string;
  message: string;
  timestamp: string;
}

export interface SeverityCounts {
  critical: number;
  high: number;
  medium: number;
  low: number;
}

export interface EnvironmentTask {
  id: string;
  name: string;
  description: string;
  goal: string;
  category: string;
  target: string;
  status: TaskStatus;
  starred: boolean;
  pinned: boolean;
  archived: boolean;
  progressDone: number;
  progressTotal: number;
  findings: SeverityCounts;
  model: string;
  createdAt: string;
  graph: ExplorationGraph;
  broadcasts: TaskBroadcastEntry[];
  sessions: TaskWorkerSession[];
}

export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'DELETE' | 'PATCH';

export interface TrafficFlow {
  id: string;
  timestamp: string;
  host: string;
  method: HttpMethod;
  path: string;
  url: string;
  status: number;
  contentType: string;
  sizeBytes: number;
  durationMs: number;
  requestHeaders: Record<string, string>;
  requestBody: string;
  responseHeaders: Record<string, string>;
  responseBody: string;
  linkedFindingId?: string | null;
}

export type FindingSeverity = 'critical' | 'high' | 'medium' | 'low';
export type FindingVerification = 'confirmed' | 'needs-retest' | 'fixed';

export interface SecurityFinding {
  id: string;
  title: string;
  severity: FindingSeverity;
  taskId: string;
  endpoint: string;
  verification: FindingVerification;
  evidence: string;
  remediation: string;
  linkedFlowIds: string[];
  discoveredAt: string;
}

export interface TrackedAsset {
  id: string;
  host: string;
  kind: 'web' | 'api' | 'internal' | 'service';
  ports: string;
  inScope: boolean;
  source: string;
  lastSyncedAt: string;
}

export interface TestCredential {
  id: string;
  label: string;
  username: string;
  secret: string;
  scope: string;
  role: string;
  verified: boolean;
}

export interface RetestRun {
  id: string;
  findingId: string;
  findingTitle: string;
  status: 'passed' | 'vulnerable' | 'running';
  ranAt: string;
  summary: string;
}

export type ApprovalRecordStatus = 'pending' | 'allowed' | 'denied';
export type DecisionSource = 'model-decision' | 'rule-match' | 'operator';

export interface ApprovalRecord {
  id: string;
  num: number;
  tool: string;
  sourceTaskId: string;
  workLabel: string;
  matchedRule: string;
  ruleSummary: string;
  decisionSource: DecisionSource;
  argumentsJson: string;
  status: ApprovalRecordStatus;
  decidedBy: string;
  requestedAt: string;
  decidedAt: string;
  contextSummary: string;
  executionOutput?: string;
}

export interface InterceptionRule {
  id: string;
  name: string;
  toolName: string;
  pattern: string;
  action: 'require-approval' | 'deny' | 'allow';
  enabled: boolean;
  hitCount: number;
}

export interface AssetInterceptionRule {
  id: string;
  hostPattern: string;
  mode: 'intercept' | 'passthrough' | 'block';
  enabled: boolean;
  note: string;
}

export interface AutomationWorkflow {
  id: string;
  name: string;
  trigger: string;
  actionSummary: string;
  enabled: boolean;
  lastRun: string;
  runCount: number;
}

export interface McpServerConfig {
  id: string;
  name: string;
  transport: 'stdio' | 'sse' | 'http';
  endpoint: string;
  connected: boolean;
  tools: string[];
  latencyMs: number | null;
}

export interface AgentSkillConfig {
  id: string;
  name: string;
  category: string;
  description: string;
  enabled: boolean;
  triggers: string;
}

export interface LlmRecordingEntry {
  id: string;
  timestamp: string;
  provider: string;
  model: string;
  taskId: string;
  promptTokens: number;
  completionTokens: number;
  latencyMs: number;
  status: 'ok' | 'error';
  requestSummary: string;
  responseSummary: string;
}

export type LogLevel = 'info' | 'warn' | 'error' | 'debug';

export interface SystemLogEntry {
  id: string;
  timestamp: string;
  level: LogLevel;
  source: string;
  message: string;
}

export interface AppNotification {
  id: string;
  title: string;
  detail: string;
  severity: 'info' | 'warning' | 'critical';
  timestamp: string;
  read: boolean;
  targetTab?: BlackboxTab;
  taskId?: string;
}

export interface BlackboxState {
  tasks: EnvironmentTask[];
  categories: string[];
  maxConcurrency: number;
  proxyRecording: boolean;
  proxyPort: number;
  traffic: TrafficFlow[];
  findings: SecurityFinding[];
  assets: TrackedAsset[];
  credentials: TestCredential[];
  retests: RetestRun[];
  approvalRecords: ApprovalRecord[];
  interceptionRules: InterceptionRule[];
  assetInterceptionRules: AssetInterceptionRule[];
  workflows: AutomationWorkflow[];
  mcpServers: McpServerConfig[];
  skills: AgentSkillConfig[];
  llmRecordings: LlmRecordingEntry[];
  logs: SystemLogEntry[];
  notifications: AppNotification[];
}
