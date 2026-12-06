import arrowDownSvg from '../../assets/icons/arrow-down.svg?raw';
import attachSvg from '../../assets/icons/attach.svg?raw';
import buildSvg from '../../assets/icons/build.svg?raw';
import checkSvg from '../../assets/icons/check.svg?raw';
import chevronDownSvg from '../../assets/icons/chevron-down.svg?raw';
import chevronRightSvg from '../../assets/icons/chevron-right.svg?raw';
import closeSvg from '../../assets/icons/close.svg?raw';
import copySvg from '../../assets/icons/copy.svg?raw';
import diffSvg from '../../assets/icons/diff.svg?raw';
import editFileSvg from '../../assets/icons/edit-file.svg?raw';
import editSvg from '../../assets/icons/edit.svg?raw';
import exportSvg from '../../assets/icons/export.svg?raw';
import forkSvg from '../../assets/icons/fork.svg?raw';
import newSessionSvg from '../../assets/icons/new-session.svg?raw';
import panelRightSvg from '../../assets/icons/panel-right.svg?raw';
import planSvg from '../../assets/icons/plan.svg?raw';
import readFileSvg from '../../assets/icons/read-file.svg?raw';
import repoAddSvg from '../../assets/icons/repo-add.svg?raw';
import retrySvg from '../../assets/icons/retry.svg?raw';
import searchSvg from '../../assets/icons/search.svg?raw';
import sendSvg from '../../assets/icons/send.svg?raw';
import settingsSvg from '../../assets/icons/settings.svg?raw';
import shieldEditsSvg from '../../assets/icons/shield-edits.svg?raw';
import shieldFullSvg from '../../assets/icons/shield-full.svg?raw';
import shieldSupervisedSvg from '../../assets/icons/shield-supervised.svg?raw';
import sidebarLeftSvg from '../../assets/icons/sidebar-left.svg?raw';
import stopSvg from '../../assets/icons/stop.svg?raw';
import terminalSvg from '../../assets/icons/terminal.svg?raw';
import undoSvg from '../../assets/icons/undo.svg?raw';
import workspaceSvg from '../../assets/icons/workspace.svg?raw';
import alkaloidLogoSvg from '../../assets/brand/alkaloid-logo.svg?raw';

const ICON_MAP = {
  'arrow-down': arrowDownSvg,
  attach: attachSvg,
  build: buildSvg,
  check: checkSvg,
  'chevron-down': chevronDownSvg,
  'chevron-right': chevronRightSvg,
  close: closeSvg,
  copy: copySvg,
  diff: diffSvg,
  edit: editSvg,
  'edit-file': editFileSvg,
  export: exportSvg,
  fork: forkSvg,
  'new-session': newSessionSvg,
  'panel-right': panelRightSvg,
  plan: planSvg,
  'read-file': readFileSvg,
  'repo-add': repoAddSvg,
  retry: retrySvg,
  search: searchSvg,
  send: sendSvg,
  settings: settingsSvg,
  'shield-edits': shieldEditsSvg,
  'shield-full': shieldFullSvg,
  'shield-supervised': shieldSupervisedSvg,
  'sidebar-left': sidebarLeftSvg,
  stop: stopSvg,
  terminal: terminalSvg,
  undo: undoSvg,
  workspace: workspaceSvg,
} as const;

export type IconName = keyof typeof ICON_MAP;

interface SvgIconProps {
  name: IconName;
  size?: number;
  className?: string;
}

export function SvgIcon({ name, size = 14, className = '' }: SvgIconProps) {
  const raw = ICON_MAP[name];
  const sized = raw.replace(
    '<svg ',
    `<svg width="${size}" height="${size}" style="display:block;flex-shrink:0" `,
  );

  return (
    <span
      className={`inline-flex items-center justify-center shrink-0 ${className}`}
      style={{ width: size, height: size }}
      aria-hidden="true"
      dangerouslySetInnerHTML={{ __html: sized }}
    />
  );
}

export function BrandLogo({ size = 16, className = '' }: { size?: number; className?: string }) {
  const sized = alkaloidLogoSvg.replace(
    '<svg ',
    `<svg width="${size}" height="${size}" style="display:block;flex-shrink:0" `,
  );

  return (
    <span
      data-brand-pulse
      className={`inline-flex items-center justify-center shrink-0 text-[#F4F4F5] ${className}`}
      style={{ width: size, height: size }}
      aria-hidden="true"
      dangerouslySetInnerHTML={{ __html: sized }}
    />
  );
}
