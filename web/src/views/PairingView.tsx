import { Link } from "lucide-react"
import { CopyButton } from "../components/CopyButton"
import { QrCode } from "../components/QrCode"
import { Title } from "../components/Title"
import { useMessages } from "../lib/i18n"

export function PairingView({ link }: { link: string }) {
  const t = useMessages()

  return (
    <div className="flex flex-1 flex-col gap-6 md:flex-row md:items-center md:justify-center md:gap-18">
      <div className="flex flex-col items-start gap-4 md:max-w-120 md:flex-1 md:gap-5.5">
        <Title large>{t.invite.title}</Title>
        <p className="text-lg leading-snug md:text-[21px]">{t.invite.detail}</p>
        <p className="text-[17px] leading-snug">{t.private}</p>
        <CopyButton text={link} label={t.copyLink} icon={Link} className="max-md:hidden" />
      </div>
      <div className="flex w-full flex-col items-center gap-3.5 md:max-w-110">
        <QrCode text={link} label={t.qrLabel} />
        <p className="text-[19px] font-medium md:text-[21px]">{t.waiting}</p>
        <p className="md:hidden">{t.expiry}</p>
      </div>
      <CopyButton text={link} label={t.copyLink} icon={Link} className="mt-auto md:hidden" />
    </div>
  )
}
