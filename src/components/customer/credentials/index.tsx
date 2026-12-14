import CredentialModal from "./CredentialModal";

export default function UserAccount({
  children,
  className,
  onClick,
  onClose,
  accountLinksEnabled,
}: {
  children?: React.ReactNode;
  className?: string;
  onClick?: () => void;
  onClose?: () => void;
  accountLinksEnabled?: boolean;
}) {
  return (
    <CredentialModal className={className} onClick={onClick} onClose={onClose} accountLinksEnabled={accountLinksEnabled}>
      {children}
    </CredentialModal>
  );
}
