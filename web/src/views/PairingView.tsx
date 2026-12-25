import { Link, RefreshCw } from "lucide-react"
import { ButtonLink } from "../components/Button"
import { CopyButton } from "../components/CopyButton"
import { Countdown } from "../components/Countdown"
import { Note } from "../components/Note"
import { QrCode } from "../components/QrCode"
import { Title } from "../components/Title"
import { useMessages } from "../lib/i18n"

const isLocal = (hostname: string) => /^((.+\.)?localhost\.?|127(\.\d+){3}|\[::1\])$/.test(hostname)

const exampleAddress = ({ protocol, port }: URL) => `${protocol}//192.168.1.5${port && `:${port}`}`

export function PairingView({ link, expiresAt }: { link: string; expiresAt: number }) {
  const t = useMessages()
  const url = new URL(link)

  return (
    <div className="flex flex-1 flex-col gap-6 md:flex-row md:items-center md:justify-center md:gap-18">
      <div className="flex flex-col items-start gap-4 md:max-w-120 md:flex-1 md:gap-5.5">
        <Title large>{t.invite.title}</Title>
        <p className="text-lg leading-snug md:hidden">{t.invite.detail}</p>
        <ol className="hidden flex-col gap-3.5 md:flex">
          {t.steps.map((step, index) => (
            <li key={step} className="flex items-center gap-3.5 text-xl leading-snug">
              <span
                aria-hidden="true"
                className="grid size-10 shrink-0 place-items-center rounded-2xl border-3 border-ink bg-card font-semibold"
              >
                {index + 1}
              </span>
              {step}
            </li>
          ))}
        </ol>
        <p className="text-[17px] leading-snug">{t.private}</p>
        {isLocal(url.hostname) && <Note>{t.localOnly(exampleAddress(url))}</Note>}
        <CopyButton text={link} label={t.copyLink} icon={Link} className="max-md:hidden" />
      </div>
      <div className="flex w-full flex-col items-center gap-3.5 md:max-w-110">
        <QrCode text={link} label={t.qrLabel} />
        <p className="text-[19px] font-medium md:text-[21px]">{t.waiting}</p>
        <Countdown expiresAt={expiresAt} />
        <ButtonLink icon={RefreshCw} compact href="/">
          {t.freshCode}
        </ButtonLink>
      </div>
      <CopyButton text={link} label={t.copyLink} icon={Link} className="mt-auto md:hidden" />
    </div>
  )
}
