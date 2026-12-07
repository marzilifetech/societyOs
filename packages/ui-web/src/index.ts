/**
 * @marzi/ui-web — the React DOM renderers, for admin-web and the in-app /care
 * portal.
 *
 * Colours, type, radii, shadows and motion are Tailwind classes resolved from
 * @marzi/tokens (`@marzi/tokens/tailwind` + `@marzi/tokens/css` in the app);
 * props come from the @marzi/ui-core contracts, shared with ui-native. The
 * app's Tailwind `content` must include this package's src.
 *
 * Never imports react-native: admin-web's dependency closure is exactly what
 * amplify.yml installs. See docs/guidelines/ARCHITECTURE.md §3.1.
 */

export { cn, ROLE_KEYS } from './cn';
export { Text, TEXT_TONE, TEXT_VARIANT, type TextProps } from './Text';
export { Heading, type HeadingProps } from './Heading';
export { Button, BUTTON_TONE, buttonClasses, type ButtonProps } from './Button';
export { IconButton, type IconButtonProps } from './IconButton';
export { TextLink, type TextLinkProps } from './TextLink';
export { Card, type CardProps } from './Card';
export { Badge, StatusChip } from './Badge';
export { Spinner, type SpinnerProps } from './Spinner';
export { Skeleton } from './Skeleton';
export { EmptyState } from './EmptyState';
export { ErrorState } from './ErrorState';
export { Banner, type BannerProps } from './Banner';
export { OfflineBanner, useOnlineStatus } from './OfflineBanner';
export { AsyncState } from './AsyncState';
export { ToastHost, showToast, useToast } from './Toast';
export { TextField, type TextFieldProps } from './TextField';
export { Select, type SelectProps } from './Select';
export { DateField, type DateFieldProps } from './DateField';
export { SegmentedControl } from './SegmentedControl';
export { ChipGroup } from './ChipGroup';
export { SwitchRow } from './SwitchRow';
export { Checkbox } from './Checkbox';
export { Dialog, type DialogProps } from './Dialog';
export { ConfirmDialog } from './ConfirmDialog';
export { useConfirm, type ConfirmOptions } from './useConfirm';
export { BottomSheet } from './BottomSheet';
export { Popover, type PopoverProps } from './Popover';
export { Tooltip, type TooltipProps } from './Tooltip';
export { Stat, type StatProps } from './Stat';
export { PageHeader, type PageHeaderProps } from './PageHeader';
export { DataTable, type DataColumn, type DataTableProps, type SortState } from './DataTable';
export { Pagination, type PaginationProps } from './Pagination';
export { Tabs, type TabItem, type TabsProps } from './Tabs';
export { AppShell, type AppShellProps } from './AppShell';
export { SidebarNav, type NavItem, type NavSection, type SidebarNavProps } from './SidebarNav';
export { TopBar, type TopBarProps } from './TopBar';
