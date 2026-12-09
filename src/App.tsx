import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react';
import {
  Activity,
  ArrowUpRight,
  BookMarked,
  BookOpen,
  CalendarDays,
  Check,
  CircleAlert,
  Clock3,
  LayoutDashboard,
  LoaderCircle,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldCheck,
  Trash2,
  UsersRound,
  X,
} from 'lucide-react';
import { api, getErrorMessage } from './api';
import type {
  Book,
  Dashboard,
  HubEvent,
  HubStats,
  Loan,
  Reader,
  Section,
} from './types';

type Notice = { kind: 'success' | 'error' | 'info'; text: string };
type BookDraft = {
  title: string;
  author: string;
  isbn: string;
  category: string;
  publishedYear: string;
  totalCopies: string;
};
type ReaderDraft = { name: string; email: string; phone: string };

const sections: Array<{
  id: Section;
  label: string;
  icon: typeof LayoutDashboard;
}> = [
  { id: 'overview', label: 'Resumen', icon: LayoutDashboard },
  { id: 'books', label: 'Catálogo', icon: BookOpen },
  { id: 'readers', label: 'Lectores', icon: UsersRound },
  { id: 'loans', label: 'Préstamos', icon: BookMarked },
  { id: 'audit', label: 'Auditoría', icon: Activity },
];

const categoryColors: Record<string, string> = {
  Fantasía: 'lavender',
  'Ciencia ficción': 'blue',
  Historia: 'gold',
  Literatura: 'rose',
  Infantil: 'mint',
  Otros: 'slate',
};

function formatDate(value?: string | null, withTime = false): string {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat('es-EC', {
    dateStyle: 'medium',
    ...(withTime ? { timeStyle: 'short' as const } : {}),
  }).format(date);
}

function eventDate(event: HubEvent): string | undefined {
  return (
    event.occurredAt ??
    event.recorded_at ??
    event.timestamp ??
    event.createdAt ??
    event.event_date
  );
}

function eventPayload(event: HubEvent): string {
  if (!event.payload) return '';
  if (typeof event.payload === 'string') {
    try {
      return JSON.stringify(JSON.parse(event.payload), null, 2);
    } catch {
      return event.payload;
    }
  }
  return JSON.stringify(event.payload, null, 2);
}

function App() {
  const [section, setSection] = useState<Section>('overview');
  const [notice, setNotice] = useState<Notice | null>(null);
  const [hubOnline, setHubOnline] = useState<boolean | null>(null);

  useEffect(() => {
    let active = true;
    const checkHub = () =>
      api
        .auditHealth()
        .then(() => active && setHubOnline(true))
        .catch(() => active && setHubOnline(false));
    void checkHub();
    const timer = window.setInterval(checkHub, 30000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, []);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(null), 4200);
    return () => window.clearTimeout(timer);
  }, [notice]);

  const title = sections.find((item) => item.id === section)?.label ?? 'Resumen';
  const page = useMemo(() => {
    const props = { notify: setNotice };
    switch (section) {
      case 'books':
        return <BooksPage {...props} />;
      case 'readers':
        return <ReadersPage {...props} />;
      case 'loans':
        return <LoansPage {...props} />;
      case 'audit':
        return <AuditPage />;
      default:
        return <OverviewPage notify={setNotice} />;
    }
  }, [section]);

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-mark"><BookOpen size={22} /></div>
          <div>
            <strong>Librería Aurora</strong>
            <span>Gestión de biblioteca</span>
          </div>
        </div>

        <div className="side-label">ESPACIO DE TRABAJO</div>
        <nav className="side-nav" aria-label="Navegación principal">
          {sections.map(({ id, label, icon: Icon }) => (
            <button
              className={`nav-item ${section === id ? 'active' : ''}`}
              key={id}
              onClick={() => setSection(id)}
              type="button"
            >
              <Icon size={18} strokeWidth={1.8} />
              <span>{label}</span>
              {id === 'audit' && (
                <span className={`nav-dot ${hubOnline ? 'online' : ''}`} />
              )}
            </button>
          ))}
        </nav>

        <div className="sidebar-bottom">
          <div className="side-label">SERVICIOS</div>
          <div className="service-row">
            <span className={`status-pulse ${hubOnline ? 'online' : hubOnline === false ? 'offline' : ''}`} />
            <span>Event Manager</span>
            <small>{hubOnline === null ? 'Revisando' : hubOnline ? 'Activo' : 'Sin conexión'}</small>
          </div>
          <div className="profile">
            <div className="avatar">MA</div>
            <div className="profile-copy">
              <strong>Mateo Aguirre</strong>
              <span>Administrador</span>
            </div>
            <span className="profile-menu">•••</span>
          </div>
        </div>
      </aside>

      <main className="main-area">
        <header className="topbar">
          <div className="breadcrumb"><span>Biblioteca</span><b>/</b><strong>{title}</strong></div>
          <div className="topbar-right">
            <span className="today-label"><CalendarDays size={15} />{formatDate(new Date().toISOString())}</span>
            <span className={`hub-pill ${hubOnline ? 'online' : hubOnline === false ? 'offline' : ''}`}>
              <span className="status-pulse" />
              {hubOnline === null ? 'Conectando hub' : hubOnline ? 'Hub conectado' : 'Hub desconectado'}
            </span>
          </div>
        </header>

        <div className="page-content">{page}</div>
      </main>

      {notice && (
        <div className={`toast ${notice.kind}`} role="status">
          {notice.kind === 'success' ? <Check size={17} /> : <CircleAlert size={17} />}
          <span>{notice.text}</span>
          <button type="button" aria-label="Cerrar aviso" onClick={() => setNotice(null)}><X size={15} /></button>
        </div>
      )}
    </div>
  );
}

function PageTitle({
  eyebrow,
  title,
  description,
  action,
}: {
  eyebrow: string;
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="page-heading">
      <div>
        <p className="eyebrow">{eyebrow}</p>
        <h1>{title}</h1>
        <p className="page-description">{description}</p>
      </div>
      {action}
    </div>
  );
}

function Loading({ label = 'Cargando información…' }: { label?: string }) {
  return <div className="loading"><LoaderCircle className="spin" size={20} />{label}</div>;
}

function EmptyState({ title, detail }: { title: string; detail: string }) {
  return (
    <div className="empty-state">
      <div className="empty-icon"><BookOpen size={22} /></div>
      <strong>{title}</strong>
      <span>{detail}</span>
    </div>
  );
}

function OverviewPage({ notify }: { notify: (notice: Notice) => void }) {
  const [dashboard, setDashboard] = useState<Dashboard | null>(null);
  const [books, setBooks] = useState<Book[]>([]);
  const [stats, setStats] = useState<HubStats | null>(null);
  const [events, setEvents] = useState<HubEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    Promise.all([
      api.dashboard(),
      api.books(),
      api.auditStats().catch(() => null),
      api.auditEvents().catch(() => []),
    ])
      .then(([summary, catalog, hubStats, recent]) => {
        if (!active) return;
        setDashboard(summary);
        setBooks(catalog);
        setStats(hubStats);
        setEvents(recent.slice(0, 5));
      })
      .catch((reason: unknown) => setError(getErrorMessage(reason)))
      .finally(() => active && setLoading(false));
    return () => { active = false; };
  }, []);

  if (loading) return <Loading />;
  if (error || !dashboard) {
    return <InlineError message={error || 'No se pudo cargar el resumen.'} onRetry={() => window.location.reload()} />;
  }

  const lowStock = books
    .filter((book) => book.available_copies <= 2)
    .sort((a, b) => a.available_copies - b.available_copies)
    .slice(0, 4);

  return (
    <>
      <PageTitle
        eyebrow="TU BIBLIOTECA"
        title="Buenos días, Mateo"
        description="Este es el estado de tu librería. Aquí tienes lo que necesita atención hoy."
        action={<button className="button secondary" onClick={() => window.location.reload()} type="button"><RefreshCw size={16} />Actualizar</button>}
      />
      <div className="summary-grid">
        <MetricCard icon={<BookOpen />} label="Títulos en catálogo" value={dashboard.books.titles} detail={`${dashboard.books.total_copies} ejemplares en total`} tone="ink" />
        <MetricCard icon={<UsersRound />} label="Lectores registrados" value={dashboard.readers} detail="Comunidad de la biblioteca" tone="blue" />
        <MetricCard icon={<BookMarked />} label="Préstamos activos" value={dashboard.activeLoans} detail="Libros fuera de estantería" tone="green" />
        <MetricCard icon={<Clock3 />} label="Vencidos" value={dashboard.overdueLoans} detail={dashboard.overdueLoans ? 'Requieren seguimiento' : 'Todo al día'} tone={dashboard.overdueLoans ? 'rose' : 'gold'} />
      </div>

      <div className="overview-grid">
        <section className="panel recent-panel">
          <div className="panel-heading">
            <div><p className="eyebrow">EVENT MANAGER</p><h2>Actividad reciente</h2></div>
            <button className="text-button" onClick={() => notify({ kind: 'info', text: 'Abre Auditoría en el menú lateral para ver el historial completo.' })} type="button">Ver auditoría <ArrowUpRight size={15} /></button>
          </div>
          {events.length ? (
            <div className="activity-list">
              {events.map((event, index) => <ActivityRow event={event} key={`${event._table}-${event.id}-${index}`} />)}
            </div>
          ) : (
            <EmptyState title="Aún no hay eventos" detail="Las operaciones del catálogo aparecerán aquí." />
          )}
          <div className="hub-footnote">
            <ShieldCheck size={15} />
            <span>El panel de eventos muestra datos globales del hub.</span>
            {stats && <strong>{stats.total} eventos</strong>}
          </div>
        </section>

        <section className="panel stock-panel">
          <div className="panel-heading">
            <div><p className="eyebrow">INVENTARIO</p><h2>Existencias bajas</h2></div>
            <span className="count-badge">{lowStock.length}</span>
          </div>
          {lowStock.length ? lowStock.map((book) => (
            <div className="stock-row" key={book.id}>
              <div className={`book-mini ${categoryColors[book.category] ?? 'slate'}`}><BookOpen size={17} /></div>
              <div className="stock-book"><strong>{book.title}</strong><span>{book.author}</span></div>
              <span className={`stock-count ${book.available_copies === 0 ? 'empty' : ''}`}>
                {book.available_copies === 0 ? 'Agotado' : `${book.available_copies} disp.`}
              </span>
            </div>
          )) : <EmptyState title="Inventario saludable" detail="No hay títulos con dos ejemplares o menos." />}
          <div className="inventory-total">
            <span>Disponibles ahora</span>
            <strong>{dashboard.books.available_copies}<small> ejemplares</small></strong>
          </div>
        </section>
      </div>
    </>
  );
}

function MetricCard({
  icon,
  label,
  value,
  detail,
  tone,
}: {
  icon: ReactNode;
  label: string;
  value: number;
  detail: string;
  tone: string;
}) {
  return (
    <article className="metric-card">
      <div className={`metric-icon ${tone}`}>{icon}</div>
      <span className="metric-label">{label}</span>
      <strong className="metric-value">{value.toLocaleString('es-EC')}</strong>
      <span className="metric-detail">{detail}</span>
    </article>
  );
}

function ActivityRow({ event }: { event: HubEvent }) {
  const action = event.action?.toUpperCase() ?? 'EVENTO';
  const icon = action === 'CREATE' ? <Plus size={14} /> : action === 'DELETE' ? <Trash2 size={14} /> : action === 'QUERY' ? <Search size={14} /> : <RefreshCw size={14} />;
  return (
    <div className="activity-row">
      <span className={`activity-icon ${action.toLowerCase()}`}>{icon}</span>
      <div className="activity-copy">
        <strong>{event.title || `${action} ${event.entity}`}</strong>
        <span>{event.description || `Operación ${action.toLowerCase()} en ${event.entity}.`}</span>
      </div>
      <time>{formatDate(eventDate(event), true)}</time>
    </div>
  );
}

function InlineError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="inline-error">
      <CircleAlert size={19} /><span>{message}</span>
      <button className="button secondary small" onClick={onRetry} type="button"><RefreshCw size={14} />Reintentar</button>
    </div>
  );
}

function BooksPage({ notify }: { notify: (notice: Notice) => void }) {
  const [books, setBooks] = useState<Book[]>([]);
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [dialog, setDialog] = useState<Book | null | undefined>(undefined);

  async function loadBooks() {
    setLoading(true);
    setError('');
    try {
      setBooks(await api.books(query, category));
    } catch (reason) {
      setError(getErrorMessage(reason));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { void loadBooks(); }, [query, category]);

  async function removeBook(book: Book) {
    if (!window.confirm(`¿Eliminar "${book.title}" del catálogo?`)) return;
    try {
      await api.deleteBook(book.id);
      notify({ kind: 'success', text: 'Libro eliminado. El evento de auditoría se envía en segundo plano.' });
      await loadBooks();
    } catch (reason) {
      notify({ kind: 'error', text: getErrorMessage(reason) });
    }
  }

  return (
    <>
      <PageTitle
        eyebrow="COLECCIÓN"
        title="Catálogo de libros"
        description="Administra títulos, autores y ejemplares disponibles."
        action={<button className="button primary" onClick={() => setDialog(null)} type="button"><Plus size={17} />Agregar libro</button>}
      />
      <section className="panel catalog-panel">
        <div className="toolbar">
          <form
            className="search-box"
            onSubmit={(event) => {
              event.preventDefault();
              setQuery(search.trim());
            }}
          >
            <Search size={17} />
            <input aria-label="Buscar libros" onChange={(event) => setSearch(event.target.value)} placeholder="Buscar por título, autor o ISBN" value={search} />
            <button className="search-submit" type="submit">Buscar</button>
          </form>
          <label className="select-wrap">
            <span>Categoría</span>
            <select onChange={(event) => setCategory(event.target.value)} value={category}>
              <option value="">Todas</option>
              {['Fantasía', 'Ciencia ficción', 'Historia', 'Literatura', 'Infantil', 'Otros'].map((item) => <option key={item}>{item}</option>)}
            </select>
          </label>
          <span className="result-count">{books.length} {books.length === 1 ? 'título' : 'títulos'}</span>
        </div>
        {error && <InlineError message={error} onRetry={() => void loadBooks()} />}
        {loading ? <Loading label="Cargando catálogo…" /> : books.length ? (
          <div className="book-grid">
            {books.map((book) => (
              <article className="book-card" key={book.id}>
                <div className={`book-cover ${categoryColors[book.category] ?? 'slate'}`}>
                  <span className="cover-mark"><BookOpen size={24} /></span>
                  <span className="cover-category">{book.category}</span>
                  <strong>{book.title}</strong>
                  <small>{book.author}</small>
                  <span className="cover-isbn">ISBN {book.isbn}</span>
                </div>
                <div className="book-meta">
                  <div><span>Disponibles</span><strong className={book.available_copies < 2 ? 'text-rose' : ''}>{book.available_copies} <small>/ {book.total_copies}</small></strong></div>
                  <div className="book-actions">
                    <button className="icon-button" title="Editar libro" onClick={() => setDialog(book)} type="button"><RefreshCw size={15} /></button>
                    <button className="icon-button danger" title="Eliminar libro" onClick={() => void removeBook(book)} type="button"><Trash2 size={15} /></button>
                  </div>
                </div>
              </article>
            ))}
          </div>
        ) : (
          <EmptyState title={query || category ? 'No encontramos resultados' : 'Tu catálogo está vacío'} detail={query || category ? 'Prueba con otros términos o quita el filtro.' : 'Agrega tu primer libro para comenzar.'} />
        )}
      </section>
      {dialog !== undefined && (
        <BookDialog
          initial={dialog}
          onClose={() => setDialog(undefined)}
          onSave={async (draft) => {
            try {
              const payload = {
                ...draft,
                publishedYear: draft.publishedYear ? Number(draft.publishedYear) : null,
                totalCopies: Number(draft.totalCopies),
              };
              if (dialog) {
                await api.updateBook(dialog.id, payload);
                notify({ kind: 'success', text: 'Libro actualizado. La auditoría se envía en segundo plano.' });
              } else {
                await api.createBook(payload);
                notify({ kind: 'success', text: 'Libro agregado. La auditoría se envía en segundo plano.' });
              }
              setDialog(undefined);
              await loadBooks();
            } catch (reason) {
              throw new Error(getErrorMessage(reason));
            }
          }}
        />
      )}
    </>
  );
}

function BookDialog({
  initial,
  onClose,
  onSave,
}: {
  initial: Book | null;
  onClose: () => void;
  onSave: (draft: BookDraft) => Promise<void>;
}) {
  const [draft, setDraft] = useState<BookDraft>({
    title: initial?.title ?? '',
    author: initial?.author ?? '',
    isbn: initial?.isbn ?? '',
    category: initial?.category ?? 'Literatura',
    publishedYear: initial?.published_year?.toString() ?? '',
    totalCopies: initial?.total_copies.toString() ?? '1',
  });
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError('');
    try {
      await onSave(draft);
    } catch (reason) {
      setError(getErrorMessage(reason));
    } finally {
      setSaving(false);
    }
  }

  return (
    <DialogFrame title={initial ? 'Editar libro' : 'Agregar libro'} onClose={onClose}>
      <form className="form-grid" onSubmit={submit}>
        <label className="field full"><span>Título *</span><input autoFocus maxLength={160} onChange={(e) => setDraft({ ...draft, title: e.target.value })} required value={draft.title} /></label>
        <label className="field"><span>Autor *</span><input maxLength={120} onChange={(e) => setDraft({ ...draft, author: e.target.value })} required value={draft.author} /></label>
        <label className="field"><span>ISBN *</span><input maxLength={20} onChange={(e) => setDraft({ ...draft, isbn: e.target.value })} required value={draft.isbn} /></label>
        <label className="field"><span>Categoría *</span>
          <select onChange={(e) => setDraft({ ...draft, category: e.target.value })} required value={draft.category}>
            {['Literatura', 'Fantasía', 'Ciencia ficción', 'Historia', 'Infantil', 'Otros'].map((item) => <option key={item}>{item}</option>)}
          </select>
        </label>
        <label className="field"><span>Año de publicación</span><input max={new Date().getFullYear()} min="0" onChange={(e) => setDraft({ ...draft, publishedYear: e.target.value })} type="number" value={draft.publishedYear} /></label>
        <label className="field"><span>Ejemplares totales *</span><input min="0" onChange={(e) => setDraft({ ...draft, totalCopies: e.target.value })} required type="number" value={draft.totalCopies} /></label>
        {error && <div className="form-error full"><CircleAlert size={16} />{error}</div>}
        <div className="dialog-actions full"><button className="button secondary" onClick={onClose} type="button">Cancelar</button><button className="button primary" disabled={saving} type="submit">{saving ? <LoaderCircle className="spin" size={16} /> : <Check size={16} />}{saving ? 'Guardando…' : initial ? 'Guardar cambios' : 'Agregar libro'}</button></div>
      </form>
    </DialogFrame>
  );
}

function ReadersPage({ notify }: { notify: (notice: Notice) => void }) {
  const [readers, setReaders] = useState<Reader[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [dialog, setDialog] = useState<Reader | null | undefined>(undefined);

  async function loadReaders() {
    setLoading(true);
    setError('');
    try {
      setReaders(await api.readers());
    } catch (reason) {
      setError(getErrorMessage(reason));
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => { void loadReaders(); }, []);

  async function removeReader(reader: Reader) {
    if (!window.confirm(`¿Eliminar a ${reader.name} de la comunidad?`)) return;
    try {
      await api.deleteReader(reader.id);
      notify({ kind: 'success', text: 'Lector eliminado. La auditoría se envía en segundo plano.' });
      await loadReaders();
    } catch (reason) {
      notify({ kind: 'error', text: getErrorMessage(reason) });
    }
  }

  return (
    <>
      <PageTitle eyebrow="COMUNIDAD" title="Lectores" description="Administra los datos de las personas que usan la biblioteca." action={<button className="button primary" onClick={() => setDialog(null)} type="button"><Plus size={17} />Registrar lector</button>} />
      <section className="panel">
        <div className="panel-heading"><div><p className="eyebrow">DIRECTORIO</p><h2>Comunidad lectora</h2></div><span className="count-badge">{readers.length}</span></div>
        {error && <InlineError message={error} onRetry={() => void loadReaders()} />}
        {loading ? <Loading label="Cargando lectores…" /> : readers.length ? (
          <div className="table-scroll"><table><thead><tr><th>LECTOR</th><th>CORREO</th><th>TELÉFONO</th><th>REGISTRO</th><th></th></tr></thead><tbody>
            {readers.map((reader) => <tr key={reader.id}>
              <td><div className="reader-cell"><div className="avatar reader-avatar">{reader.name.split(/\s+/).slice(0, 2).map((part) => part[0]).join('').toUpperCase()}</div><strong>{reader.name}</strong></div></td>
              <td>{reader.email}</td><td>{reader.phone || '—'}</td><td>{formatDate(reader.created_at)}</td>
              <td><div className="row-actions"><button className="icon-button" title="Editar lector" onClick={() => setDialog(reader)} type="button"><RefreshCw size={15} /></button><button className="icon-button danger" title="Eliminar lector" onClick={() => void removeReader(reader)} type="button"><Trash2 size={15} /></button></div></td>
            </tr>)}
          </tbody></table></div>
        ) : <EmptyState title="Aún no hay lectores" detail="Registra a la primera persona de tu comunidad." />}
      </section>
      {dialog !== undefined && <ReaderDialog
        initial={dialog}
        onClose={() => setDialog(undefined)}
        onSave={async (draft) => {
          try {
            if (dialog) {
              await api.updateReader(dialog.id, draft);
              notify({ kind: 'success', text: 'Lector actualizado. La auditoría se envía en segundo plano.' });
            } else {
              await api.createReader(draft);
              notify({ kind: 'success', text: 'Lector registrado. La auditoría se envía en segundo plano.' });
            }
            setDialog(undefined);
            await loadReaders();
          } catch (reason) {
            throw new Error(getErrorMessage(reason));
          }
        }}
      />}
    </>
  );
}

function ReaderDialog({
  initial,
  onClose,
  onSave,
}: {
  initial: Reader | null;
  onClose: () => void;
  onSave: (draft: ReaderDraft) => Promise<void>;
}) {
  const [draft, setDraft] = useState<ReaderDraft>({
    name: initial?.name ?? '',
    email: initial?.email ?? '',
    phone: initial?.phone ?? '',
  });
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  async function submit(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError('');
    try { await onSave(draft); } catch (reason) { setError(getErrorMessage(reason)); } finally { setSaving(false); }
  }
  return (
    <DialogFrame title={initial ? 'Editar lector' : 'Registrar lector'} onClose={onClose}>
      <form className="form-grid" onSubmit={submit}>
        <label className="field full"><span>Nombre completo *</span><input autoFocus maxLength={120} onChange={(e) => setDraft({ ...draft, name: e.target.value })} required value={draft.name} /></label>
        <label className="field full"><span>Correo electrónico *</span><input maxLength={160} onChange={(e) => setDraft({ ...draft, email: e.target.value })} required type="email" value={draft.email} /></label>
        <label className="field full"><span>Teléfono</span><input maxLength={30} onChange={(e) => setDraft({ ...draft, phone: e.target.value })} type="tel" value={draft.phone} /></label>
        {error && <div className="form-error full"><CircleAlert size={16} />{error}</div>}
        <div className="dialog-actions full"><button className="button secondary" onClick={onClose} type="button">Cancelar</button><button className="button primary" disabled={saving} type="submit">{saving ? <LoaderCircle className="spin" size={16} /> : <Check size={16} />}{saving ? 'Guardando…' : 'Guardar lector'}</button></div>
      </form>
    </DialogFrame>
  );
}

function LoansPage({ notify }: { notify: (notice: Notice) => void }) {
  const [loans, setLoans] = useState<Loan[]>([]);
  const [books, setBooks] = useState<Book[]>([]);
  const [readers, setReaders] = useState<Reader[]>([]);
  const [status, setStatus] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [bookId, setBookId] = useState('');
  const [readerId, setReaderId] = useState('');
  const [dueAt, setDueAt] = useState(() => {
    const date = new Date();
    date.setDate(date.getDate() + 14);
    return date.toISOString().slice(0, 10);
  });
  const [saving, setSaving] = useState(false);

  async function loadLoans() {
    setLoading(true);
    setError('');
    try {
      const [loanRows, bookRows, readerRows] = await Promise.all([
        api.loans(status),
        api.books(),
        api.readers(),
      ]);
      setLoans(loanRows);
      setBooks(bookRows);
      setReaders(readerRows);
    } catch (reason) {
      setError(getErrorMessage(reason));
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => { void loadLoans(); }, [status]);

  async function createLoan(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    try {
      await api.createLoan({ bookId: Number(bookId), readerId: Number(readerId), dueAt });
      notify({ kind: 'success', text: 'Préstamo registrado y el inventario actualizado. La auditoría se envía en segundo plano.' });
      setShowForm(false);
      setBookId('');
      setReaderId('');
      await loadLoans();
    } catch (reason) {
      notify({ kind: 'error', text: getErrorMessage(reason) });
    } finally {
      setSaving(false);
    }
  }

  async function returnLoan(loan: Loan) {
    try {
      await api.returnLoan(loan.id);
      notify({ kind: 'success', text: 'Devolución registrada; el ejemplar volvió al inventario.' });
      await loadLoans();
    } catch (reason) {
      notify({ kind: 'error', text: getErrorMessage(reason) });
    }
  }

  return (
    <>
      <PageTitle eyebrow="CIRCULACIÓN" title="Préstamos" description="Registra salidas y devoluciones manteniendo el inventario sincronizado." action={<button className="button primary" onClick={() => setShowForm((value) => !value)} type="button"><Plus size={17} />Nuevo préstamo</button>} />
      {showForm && (
        <section className="panel loan-form-panel">
          <div className="panel-heading"><div><p className="eyebrow">NUEVO MOVIMIENTO</p><h2>Registrar préstamo</h2></div><button className="icon-button" onClick={() => setShowForm(false)} type="button" aria-label="Cerrar"><X size={18} /></button></div>
          <form className="loan-form" onSubmit={createLoan}>
            <label className="field"><span>Libro *</span><select onChange={(e) => setBookId(e.target.value)} required value={bookId}><option value="">Selecciona un título</option>{books.filter((book) => book.available_copies > 0).map((book) => <option key={book.id} value={book.id}>{book.title} ({book.available_copies} disponibles)</option>)}</select></label>
            <label className="field"><span>Lector *</span><select onChange={(e) => setReaderId(e.target.value)} required value={readerId}><option value="">Selecciona un lector</option>{readers.map((reader) => <option key={reader.id} value={reader.id}>{reader.name}</option>)}</select></label>
            <label className="field"><span>Fecha de devolución *</span><input min={new Date().toISOString().slice(0, 10)} onChange={(e) => setDueAt(e.target.value)} required type="date" value={dueAt} /></label>
            <button className="button primary loan-submit" disabled={saving || !books.some((book) => book.available_copies > 0) || !readers.length} type="submit">{saving ? <LoaderCircle className="spin" size={16} /> : <Check size={16} />}{saving ? 'Guardando…' : 'Confirmar préstamo'}</button>
          </form>
          {!books.some((book) => book.available_copies > 0) && <p className="hint">No hay ejemplares disponibles. Agrega libros o registra devoluciones.</p>}
          {!readers.length && <p className="hint">Primero registra al menos un lector.</p>}
        </section>
      )}
      <section className="panel">
        <div className="panel-heading">
          <div><p className="eyebrow">HISTORIAL</p><h2>Movimientos de ejemplares</h2></div>
          <label className="select-wrap compact"><span>Estado</span><select onChange={(e) => setStatus(e.target.value)} value={status}><option value="">Todos</option><option value="active">Activos</option><option value="returned">Devueltos</option></select></label>
        </div>
        {error && <InlineError message={error} onRetry={() => void loadLoans()} />}
        {loading ? <Loading label="Cargando préstamos…" /> : loans.length ? (
          <div className="table-scroll"><table><thead><tr><th>LIBRO / LECTOR</th><th>PRÉSTAMO</th><th>VENCIMIENTO</th><th>ESTADO</th><th></th></tr></thead><tbody>
            {loans.map((loan) => {
              const overdue = loan.status === 'active' && Date.parse(loan.due_at) < Date.now();
              return <tr key={loan.id}>
                <td><div className="loan-book-cell"><div className="book-mini blue"><BookOpen size={17} /></div><div><strong>{loan.book_title}</strong><span>{loan.reader_name}</span></div></div></td>
                <td>{formatDate(loan.borrowed_at)}</td><td>{formatDate(loan.due_at)}</td>
                <td><span className={`status-tag ${loan.status === 'returned' ? 'returned' : overdue ? 'overdue' : 'active'}`}><span />{loan.status === 'returned' ? 'Devuelto' : overdue ? 'Vencido' : 'Activo'}</span></td>
                <td>{loan.status === 'active' && <button className="button secondary small" onClick={() => void returnLoan(loan)} type="button"><RotateCcw size={14} />Registrar devolución</button>}</td>
              </tr>;
            })}
          </tbody></table></div>
        ) : <EmptyState title="No hay préstamos" detail="Los préstamos registrados aparecerán en este historial." />}
      </section>
    </>
  );
}

function AuditPage() {
  const [events, setEvents] = useState<HubEvent[]>([]);
  const [stats, setStats] = useState<HubStats | null>(null);
  const [online, setOnline] = useState<boolean | null>(null);
  const [entity, setEntity] = useState('');
  const [scope, setScope] = useState<'app' | 'all'>('app');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  async function loadAudit() {
    setLoading(true);
    setError('');
    try {
      const [eventRows, statRows, health] = await Promise.all([
        api.auditEvents(entity, scope),
        api.auditStats(),
        api.auditHealth(),
      ]);
      setEvents(eventRows);
      setStats(statRows);
      setOnline(health.status === 'ok' && health.database !== 'down');
    } catch (reason) {
      setOnline(false);
      setError(getErrorMessage(reason));
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => { void loadAudit(); }, [entity, scope]);

  return (
    <>
      <PageTitle eyebrow="TRAZABILIDAD" title="Auditoría de eventos" description="Revisa las operaciones registradas en Event Manager." action={<button className="button secondary" onClick={() => void loadAudit()} type="button"><RefreshCw size={16} />Actualizar</button>} />
      <div className={`connection-banner ${online ? 'connected' : online === false ? 'disconnected' : ''}`}>
        {online ? <ShieldCheck size={18} /> : <CircleAlert size={18} />}
        <div><strong>{online === null ? 'Verificando Event Manager' : online ? 'Event Manager disponible' : 'Event Manager no disponible'}</strong><span>{online ? 'La auditoría se registra en el hub independiente.' : 'La librería continúa operativa; los eventos no se pueden consultar ahora.'}</span></div>
        {online === false && <button className="text-button" onClick={() => void loadAudit()} type="button">Reintentar</button>}
      </div>

      {stats && <div className="audit-stats">
        <MetricCard icon={<Plus />} label="CREATE · global" value={stats.create} detail="Todas las aplicaciones del hub" tone="green" />
        <MetricCard icon={<RefreshCw />} label="UPDATE · global" value={stats.update} detail="Todas las aplicaciones del hub" tone="blue" />
        <MetricCard icon={<Trash2 />} label="DELETE · global" value={stats.delete} detail="Todas las aplicaciones del hub" tone="rose" />
        <MetricCard icon={<Search />} label="QUERY · global" value={stats.query} detail={`${stats.total} eventos globales`} tone="gold" />
      </div>}
      <section className="panel">
        <div className="panel-heading audit-heading">
          <div><p className="eyebrow">HISTORIAL</p><h2>{scope === 'app' ? 'Librería Aurora' : 'Todo el hub'}</h2></div>
          <div className="audit-filters">
            <label className="select-wrap compact"><span>Origen</span><select onChange={(e) => setScope(e.target.value as 'app' | 'all')} value={scope}><option value="app">Esta librería</option><option value="all">Todo el hub</option></select></label>
            <label className="select-wrap compact"><span>Entidad</span><select onChange={(e) => setEntity(e.target.value)} value={entity}><option value="">Todas</option><option value="libro">Libros</option><option value="lector">Lectores</option><option value="prestamo">Préstamos</option></select></label>
          </div>
        </div>
        {error && <InlineError message={error} onRetry={() => void loadAudit()} />}
        {loading ? <Loading label="Consultando Event Manager…" /> : events.length ? (
          <div className="audit-list">
            {events.map((event, index) => <AuditRow event={event} key={`${event._table}-${event.id}-${index}`} />)}
          </div>
        ) : <EmptyState title="No hay eventos para mostrar" detail="Realiza una operación en el catálogo o cambia los filtros." />}
        <p className="global-note"><ShieldCheck size={14} />Las tarjetas muestran el total global del Event Manager; el historial puede filtrarse por origen y entidad.</p>
      </section>
    </>
  );
}

function AuditRow({ event }: { event: HubEvent }) {
  const action = event.action?.toUpperCase() ?? 'EVENT';
  const Icon = action === 'CREATE' ? Plus : action === 'DELETE' ? Trash2 : action === 'QUERY' ? Search : RefreshCw;
  return (
    <details className="audit-row">
      <summary>
        <span className={`activity-icon ${action.toLowerCase()}`}><Icon size={14} /></span>
        <span className="audit-main"><strong>{event.title || `${action} ${event.entity}`}</strong><small>{event.description || `Entidad ${event.entity}`}</small></span>
        <span className="audit-source">{event.source}</span>
        <span className={`action-badge ${action.toLowerCase()}`}>{action}</span>
        <time>{formatDate(eventDate(event), true)}</time>
      </summary>
      {event.payload && <pre className="payload-view">{eventPayload(event)}</pre>}
    </details>
  );
}

function DialogFrame({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  return (
    <div className="dialog-backdrop" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <section aria-labelledby="dialog-title" aria-modal="true" className="dialog" role="dialog">
        <div className="dialog-heading"><div><p className="eyebrow">LIBRERÍA AURORA</p><h2 id="dialog-title">{title}</h2></div><button className="icon-button" onClick={onClose} type="button" aria-label="Cerrar diálogo"><X size={18} /></button></div>
        {children}
      </section>
    </div>
  );
}

export default App;
