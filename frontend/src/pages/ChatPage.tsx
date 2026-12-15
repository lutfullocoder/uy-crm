import { MessageCircle } from 'lucide-react'
import { Link } from 'react-router'
import { PageHeader } from '../components/ui'
import { buttonVariants } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { Card } from '@/components/ui/card'

/** Chat — backendda API hali yo'q (BACKEND_TODO.md). */
export function ChatPage() {
  return (
    <div className="page-container">
      <PageHeader title="Chat" />
      <Card className="flex flex-col items-center gap-2 p-8 text-center">
        <MessageCircle size={24} className="text-muted" />
        <div className="text-sm">Ichki chat hali ulanmagan.</div>
        <div className="max-w-md text-sm text-muted">
          Mijozlar bilan yozishmalar lid kartasidagi lentada ko'rinadi. Bildirishnomalarni Telegram'ga ulash — qo'ng'iroqcha menyusida.
        </div>
        <Link to="/leads" data-slot="button" className={cn(buttonVariants({ variant: 'outline' }), 'mt-2')}>Lidlarga o'tish</Link>
      </Card>
    </div>
  )
}
