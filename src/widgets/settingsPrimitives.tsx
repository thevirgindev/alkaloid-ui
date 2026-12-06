import { ReactNode, useId } from 'react';

export function ToggleSwitch({
  checked,
  onToggle,
  label,
  descriptionId,
}: {
  checked: boolean;
  onToggle: () => void;
  label: string;
  descriptionId?: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      aria-describedby={descriptionId}
      onClick={onToggle}
      className={`w-8 h-4.5 rounded-full p-0.5 cursor-pointer transition-colors shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E4E4E7] ${
        checked ? 'bg-[#E4E4E7]' : 'bg-[#272730]'
      }`}
    >
      <span
        className={`block w-3.5 h-3.5 rounded-full bg-[#09090B] transition-transform duration-150 ${
          checked ? 'translate-x-3.5' : 'translate-x-0'
        }`}
      />
    </button>
  );
}

export function SettingsGroup({
  title,
  action,
  children,
}: {
  title: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-3">
        <h4 className="text-[11.5px] font-medium text-[#8E8E98] m-0">{title}</h4>
        {action}
      </div>
      <div className="rounded-[8px] border border-[#1A1A20] bg-[#09090B] divide-y divide-[#16161B]">
        {children}
      </div>
    </section>
  );
}

export function SettingToggleRow({
  title,
  description,
  checked,
  onToggle,
}: {
  title: string;
  description: string;
  checked: boolean;
  onToggle: () => void;
}) {
  const descId = useId();

  return (
    <div className="px-3.5 py-2.5 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-4">
      <div className="min-w-0 flex flex-col gap-0.5">
        <span className="text-[12.5px] font-medium text-[#F4F4F5]">{title}</span>
        <p id={descId} className="text-[11.5px] text-[#6E6E77] leading-[1.35] m-0">
          {description}
        </p>
      </div>
      <ToggleSwitch
        checked={checked}
        onToggle={onToggle}
        label={title}
        descriptionId={descId}
      />
    </div>
  );
}

export function SettingActionRow({
  title,
  description,
  actions,
}: {
  title: string;
  description: string;
  actions: ReactNode;
}) {
  return (
    <div className="px-3.5 py-2.5 flex flex-wrap sm:flex-nowrap items-center justify-between gap-2.5 sm:gap-4">
      <div className="min-w-[180px] flex-1 flex flex-col gap-0.5">
        <span className="text-[12.5px] font-medium text-[#F4F4F5]">{title}</span>
        <span className="text-[11.5px] text-[#6E6E77] leading-[1.35]">{description}</span>
      </div>
      <div className="flex flex-wrap items-center gap-1.5 shrink-0">{actions}</div>
    </div>
  );
}
