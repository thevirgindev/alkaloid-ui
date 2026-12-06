import { FormEvent, useState } from 'react';
import {
  AgentSkillConfig,
  AutomationWorkflow,
  McpServerConfig,
} from '../../model/blackboxTypes';

interface AutomationTabProps {
  workflows: AutomationWorkflow[];
  mcpServers: McpServerConfig[];
  skills: AgentSkillConfig[];
  onToggleWorkflow: (id: string) => void;
  onRunWorkflowNow: (id: string) => void;
  onAddWorkflow: (name: string, trigger: string, actionSummary: string) => void;
  onToggleMcpServer: (id: string) => void;
  onToggleSkill: (id: string) => void;
  onExecuteTool: (toolName: string, target: string) => string;
  onSendToChat: (prompt: string) => void;
}

export function AutomationTab({
  workflows,
  mcpServers,
  skills,
  onToggleWorkflow,
  onRunWorkflowNow,
  onAddWorkflow,
  onToggleMcpServer,
  onToggleSkill,
  onExecuteTool,
  onSendToChat,
}: AutomationTabProps) {
  const [subView, setSubView] = useState<'workflows' | 'mcp' | 'skills' | 'tools'>('workflows');
  const [wfName, setWfName] = useState('');
  const [wfTrigger, setWfTrigger] = useState('');
  const [wfAction, setWfAction] = useState('');
  const [execTool, setExecTool] = useState('bash');
  const [execTarget, setExecTarget] = useState('cargo check -p alkaloid-app');
  const [execHistory, setExecHistory] = useState<Array<{ id: string; cmd: string; output: string }>>([]);

  const handleWorkflowSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!wfName.trim() || !wfTrigger.trim()) return;
    onAddWorkflow(
      wfName.trim(),
      wfTrigger.trim(),
      wfAction.trim() || 'Record diagnostic event & notify operator',
    );
    setWfName('');
    setWfTrigger('');
    setWfAction('');
  };

  const handleToolRun = (e: FormEvent) => {
    e.preventDefault();
    if (!execTarget.trim()) return;
    const out = onExecuteTool(execTool, execTarget.trim());
    setExecHistory((prev) => [
      { id: `${Date.now()}`, cmd: `${execTool} ${execTarget.trim()}`, output: out },
      ...prev.slice(0, 9),
    ]);
  };

  return (
    <div className="w-full h-full flex flex-col min-h-0 p-4 gap-3 overflow-y-auto">
      <div className="flex items-center gap-4 border-b border-[#1A1A20] shrink-0">
        {(
          [
            { id: 'workflows', label: `Workflows (${workflows.length})` },
            { id: 'mcp', label: `MCP Servers (${mcpServers.length})` },
            { id: 'skills', label: `Skills (${skills.length})` },
            { id: 'tools', label: 'Tool Execution' },
          ] as const
        ).map((tab) => {
          const active = subView === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSubView(tab.id)}
              className={`relative pb-2 text-[12px] cursor-pointer ${
                active ? 'text-[#F4F4F5] font-medium' : 'text-[#6E6E77] hover:text-[#A1A1AA]'
              }`}
            >
              {tab.label}
              {active && <span className="absolute left-0 right-0 bottom-0 h-[1.5px] bg-[#E4E4E7]" />}
            </button>
          );
        })}
      </div>

      {subView === 'workflows' && (
        <div className="flex flex-col gap-3">
          <form onSubmit={handleWorkflowSubmit} className="flex flex-wrap items-center gap-2">
            <input
              value={wfName}
              onChange={(e) => setWfName(e.target.value)}
              placeholder="Automation name"
              className="w-48 h-7 px-2.5 rounded-[6px] border border-[#1A1A20] bg-[#09090B] text-[11.5px] text-[#F4F4F5] outline-none"
            />
            <input
              value={wfTrigger}
              onChange={(e) => setWfTrigger(e.target.value)}
              placeholder="Trigger (e.g. On new 401 response)"
              className="w-52 h-7 px-2.5 rounded-[6px] border border-[#1A1A20] bg-[#09090B] text-[11.5px] text-[#F4F4F5] outline-none"
            />
            <input
              value={wfAction}
              onChange={(e) => setWfAction(e.target.value)}
              placeholder="Action summary"
              className="flex-1 min-w-[160px] h-7 px-2.5 rounded-[6px] border border-[#1A1A20] bg-[#09090B] text-[11.5px] text-[#F4F4F5] outline-none"
            />
            <button
              type="submit"
              disabled={!wfName.trim() || !wfTrigger.trim()}
              className="h-7 px-3 rounded-[6px] bg-[#1A1A20] hover:bg-[#272730] disabled:opacity-40 text-[11.5px] text-[#F4F4F5] cursor-pointer"
            >
              + Add workflow
            </button>
          </form>

          <div className="rounded-[8px] border border-[#1A1A20] bg-[#0B0B0E] divide-y divide-[#1A1A20]">
            {workflows.map((wf) => (
              <div key={wf.id} className="px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0 flex flex-col gap-0.5">
                  <span className="text-[12.5px] font-medium text-[#F4F4F5]">{wf.name}</span>
                  <span className="font-mono text-[11px] text-[#71717A]">
                    {wf.trigger} → {wf.actionSummary} · {wf.runCount} runs · last {wf.lastRun}
                  </span>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => onRunWorkflowNow(wf.id)}
                    className="h-6 px-2.5 rounded-[5px] bg-[#1A1A20] hover:bg-[#272730] text-[11px] text-[#F4F4F5] cursor-pointer"
                  >
                    Run now
                  </button>
                  <button
                    type="button"
                    onClick={() => onToggleWorkflow(wf.id)}
                    className="h-6 px-2.5 rounded-[5px] border border-[#272730] bg-[#131317] text-[11px] cursor-pointer"
                    style={{ color: wf.enabled ? '#5FD08A' : '#71717A' }}
                  >
                    {wf.enabled ? 'Enabled' : 'Disabled'}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {subView === 'mcp' && (
        <div className="rounded-[8px] border border-[#1A1A20] bg-[#0B0B0E] divide-y divide-[#1A1A20]">
          {mcpServers.map((mcp) => (
            <div key={mcp.id} className="px-3.5 py-3 flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0 flex flex-col gap-1">
                <div className="flex items-center gap-2">
                  <span className="text-[12.5px] font-medium text-[#F4F4F5]">{mcp.name}</span>
                  <span className="font-mono text-[10.5px] text-[#6E6E77]">{mcp.transport}</span>
                  {mcp.latencyMs !== null && (
                    <span className="font-mono text-[10.5px] text-[#5FD08A] tabular-nums">
                      {mcp.latencyMs}ms
                    </span>
                  )}
                </div>
                <div className="font-mono text-[11px] text-[#71717A] truncate">{mcp.endpoint}</div>
                <div className="font-mono text-[10.5px] text-[#A1A1AA]">
                  Tools: {mcp.tools.join(', ')}
                </div>
              </div>
              <button
                type="button"
                onClick={() => onToggleMcpServer(mcp.id)}
                className="h-7 px-3 rounded-[6px] border border-[#272730] bg-[#131317] hover:bg-[#1A1A20] text-[11.5px] cursor-pointer"
                style={{ color: mcp.connected ? '#5FD08A' : '#E4E4E7' }}
              >
                {mcp.connected ? 'Connected' : 'Connect'}
              </button>
            </div>
          ))}
        </div>
      )}

      {subView === 'skills' && (
        <div className="rounded-[8px] border border-[#1A1A20] bg-[#0B0B0E] divide-y divide-[#1A1A20]">
          {skills.map((skill) => (
            <div key={skill.id} className="px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0 flex flex-col gap-0.5">
                <div className="flex items-center gap-2">
                  <span className="font-mono text-[12px] font-medium text-[#F4F4F5]">{skill.name}</span>
                  <span className="text-[11px] text-[#6E6E77]">
                    {skill.category} · {skill.triggers}
                  </span>
                </div>
                <span className="text-[11.5px] text-[#A1A1AA]">{skill.description}</span>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => onSendToChat(`${skill.triggers} `)}
                  className="h-6 px-2.5 rounded-[5px] bg-[#1A1A20] hover:bg-[#272730] text-[11px] text-[#F4F4F5] cursor-pointer"
                >
                  Invoke in Chat
                </button>
                <button
                  type="button"
                  onClick={() => onToggleSkill(skill.id)}
                  className="h-6 px-2.5 rounded-[5px] border border-[#272730] bg-[#131317] text-[11px] cursor-pointer"
                  style={{ color: skill.enabled ? '#5FD08A' : '#71717A' }}
                >
                  {skill.enabled ? 'Active' : 'Disabled'}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {subView === 'tools' && (
        <div className="flex flex-col gap-3">
          <form onSubmit={handleToolRun} className="flex flex-wrap items-center gap-2">
            <select
              value={execTool}
              onChange={(e) => setExecTool(e.target.value)}
              className="h-8 px-2.5 rounded-[6px] border border-[#272730] bg-[#09090B] font-mono text-[12px] text-[#F4F4F5] outline-none"
            >
              <option value="bash">bash</option>
              <option value="read_file">read_file</option>
              <option value="http_probe">http_probe</option>
            </select>
            <input
              value={execTarget}
              onChange={(e) => setExecTarget(e.target.value)}
              placeholder="Command, path, or URL..."
              className="flex-1 min-w-[200px] h-8 px-3 rounded-[6px] border border-[#272730] bg-[#09090B] font-mono text-[12px] text-[#F4F4F5] outline-none"
            />
            <button
              type="submit"
              disabled={!execTarget.trim()}
              className="h-8 px-3 rounded-[6px] bg-[#E4E4E7] hover:opacity-90 disabled:opacity-40 text-[12px] font-medium text-[#09090B] cursor-pointer"
            >
              Execute Tool
            </button>
          </form>

          <div className="rounded-[8px] border border-[#1A1A20] bg-[#0B0B0E] divide-y divide-[#1A1A20] font-mono text-[11.5px]">
            {execHistory.length === 0 ? (
              <div className="p-4 text-[#6E6E77] font-sans text-[12px]">
                Run a tool command directly to inspect execution output and policy logging.
              </div>
            ) : (
              execHistory.map((item) => (
                <div key={item.id} className="p-3 flex flex-col gap-1">
                  <div className="text-[#F4F4F5]">$ {item.cmd}</div>
                  <pre className="text-[#7FE0A3] whitespace-pre-wrap m-0">{item.output}</pre>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
