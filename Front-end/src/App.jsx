import { useEffect, useMemo, useState } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import toast from 'react-hot-toast'
import './App.css'

const API_URL = import.meta.env.VITE_API_URL || 'https://nizam-trip.duckdns.org/api'
const CATEGORIES = ['Petrol', 'Food', 'Room / Accommodation', 'Snacks', 'Toll', 'Parking', 'Shopping', 'Activities', 'Other']
const DEFAULT_MEMBER_COST = 300
const EMPTY_RECORD = Object.freeze({})
let activeAccessToken = null

function setActiveAccessToken(token) {
  activeAccessToken = token
}

async function renewAccessToken() {
  const response = await fetch(`${API_URL}/auth/refresh`, {
    method: 'POST',
    credentials: 'include',
  })
  const result = await response.json().catch(() => ({}))
  if (!response.ok) {
    const issue = new Error(result.message || 'Your session has expired. Please sign in again.')
    issue.status = response.status
    throw issue
  }
  return result
}

const today = () => {
  const date = new Date()
  date.setMinutes(date.getMinutes() - date.getTimezoneOffset())
  return date.toISOString().slice(0, 10)
}
const money = (amount = 0) => new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 2,
}).format(amount)
const dateLabel = (date) => date ? new Date(date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '—'
const idOf = (value) => typeof value === 'string' ? value : value?._id

async function request(path, { token, ...options } = {}) {
  const send = (authToken) => fetch(`${API_URL}${path}`, {
    ...options,
    credentials: 'include',
    headers: {
      ...(options.body ? { 'Content-Type': 'application/json' } : {}),
      ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
      ...options.headers,
    },
  })
  const requestToken = path === '/trips' || path.startsWith('/trips/')
    ? activeAccessToken || token
    : token
  let response = await send(requestToken)
  if (response.status === 401 && (path === '/trips' || path.startsWith('/trips/'))) {
    try {
      const session = await renewAccessToken()
      setActiveAccessToken(session.accessToken)
      response = await send(session.accessToken)
    } catch (issue) {
      setActiveAccessToken(null)
      window.dispatchEvent(new Event('auth:expired'))
      throw issue
    }
  }
  if (!response.ok) {
    const result = await response.json().catch(() => ({}))
    const issue = new Error(result.message || 'Something went wrong. Please try again.')
    issue.status = response.status
    throw issue
  }
  return response.status === 204 ? null : response.json()
}

function Icon({ name }) {
  const paths = {
    overview: <><rect x="3" y="3" width="7" height="7" rx="1" /><rect x="14" y="3" width="7" height="7" rx="1" /><rect x="3" y="14" width="7" height="7" rx="1" /><rect x="14" y="14" width="7" height="7" rx="1" /></>,
    expenses: <><path d="M4 5h16M4 10h16M4 15h10" /><path d="m16 18 2 2 4-4" /></>,
    members: <><circle cx="9" cy="8" r="3" /><path d="M3 20v-1a6 6 0 0 1 12 0v1M16 5.2a3 3 0 0 1 0 5.6M18 14a5 5 0 0 1 3 4.6V20" /></>,
    calculator: <><rect x="4" y="2" width="16" height="20" rx="2" /><path d="M8 6h8M8 11h.01M12 11h.01M16 11h.01M8 15h.01M12 15h.01M16 15h.01M8 19h.01M12 19h.01M16 19h.01" /></>,
    arrow: <><path d="M5 12h14M13 6l6 6-6 6" /></>,
    plus: <><path d="M12 5v14M5 12h14" /></>,
    close: <><path d="m18 6-12 12M6 6l12 12" /></>,
    share: <><circle cx="18" cy="5" r="3" /><circle cx="6" cy="12" r="3" /><circle cx="18" cy="19" r="3" /><path d="m8.6 10.6 6.8-4.2m-6.8 7 6.8 4.2" /></>,
    download: <><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3" /></>,
    back: <><path d="m15 18-6-6 6-6" /></>,
  }
  return <svg className="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{paths[name]}</svg>
}

function Empty({ title, text, action }) {
  return <div className="empty-state"><span className="empty-icon">✳</span><h3>{title}</h3><p>{text}</p>{action}</div>
}

function Field({ label, children, ...props }) {
  return <label className="field"><span>{label}</span>{children || <input {...props} />}</label>
}

function ValidationMessage({ message }) {
  return message ? <small className="field-error" role="alert">{message}</small> : null
}

function App() {
  const publicToken = window.location.pathname.match(/^\/trip\/([^/]+)/)?.[1]
  const loginForm = useForm({ mode: 'onTouched' })
  const [token, setToken] = useState(null)
  const [admin, setAdmin] = useState(null)
  const [trips, setTrips] = useState([])
  const [trip, setTrip] = useState(null)
  const [view, setView] = useState('overview')
  const [modal, setModal] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [shareUrl, setShareUrl] = useState('')
  const [calc, setCalc] = useState({ distance: '', mileage: '', price: '', people: 1 })

  const isPublic = Boolean(publicToken)
  const isAdmin = Boolean(token && admin && !isPublic)
  const isLoginRoute = window.location.pathname === '/login'
  const totalContributions = trip?.memberContributions || []
  const expenses = trip?.expenses || []
  const contributions = trip?.contributions || []
  const members = trip?.members || []
  async function loadTrips(authToken = token) {
    const results = await request('/trips', { token: authToken })
    setTrips(results)
    if (!trip && results.length) setTrip(results[0])
    else if (trip) {
      const selectedTrip = results.find((item) => item._id === trip._id) || results[0] || null
      if (selectedTrip?._id !== trip._id) setShareUrl('')
      setTrip(selectedTrip)
    }
  }

  function selectTrip(selectedTrip) {
    setTrip(selectedTrip)
    setShareUrl('')
  }

  async function loadPublicTrip() {
    const result = await request(`/public/trips/${publicToken}`)
    setTrip(result)
  }

  useEffect(() => {
    localStorage.removeItem('trip-admin-token')
    localStorage.removeItem('trip-admin')
  }, [])

  useEffect(() => {
    let active = true
    async function initialize() {
      setLoading(true)
      try {
        if (isPublic) {
          await loadPublicTrip()
        } else if (token) {
          await loadTrips(token)
        } else {
          const session = await request('/auth/refresh', { method: 'POST' })
          if (active) {
            setActiveAccessToken(session.accessToken)
            setAdmin(session.admin)
            setToken(session.accessToken)
          }
        }
      } catch (issue) {
        if (active) {
          if (issue.status !== 401) {
            setError(issue.message)
            if (!isPublic) toast.error(issue.message)
          }
        }
      } finally {
        if (active) setLoading(false)
      }
    }
    initialize()
    return () => { active = false }
  // Loading is tied to identity/path changes; refreshes happen explicitly after writes.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token, publicToken])

  useEffect(() => {
    if (loading || isPublic) return
    if (isAdmin && isLoginRoute) {
      window.history.replaceState(null, '', '/')
    } else if (!isAdmin && !isLoginRoute) {
      window.history.replaceState(null, '', '/login')
    }
  }, [loading, isAdmin, isLoginRoute, isPublic])

  function clearAdminSession() {
    setActiveAccessToken(null)
    setToken(null)
    setAdmin(null)
    setTrips([])
    setTrip(null)
  }

  useEffect(() => {
    const expireSession = () => {
      setActiveAccessToken(null)
      setToken(null)
      setAdmin(null)
      setTrips([])
      setTrip(null)
    }
    window.addEventListener('auth:expired', expireSession)
    return () => window.removeEventListener('auth:expired', expireSession)
  }, [])

  async function logout() {
    try {
      await request('/auth/logout', { method: 'POST' })
    } catch (issue) {
      toast.error(issue.message)
    } finally {
      clearAdminSession()
    }
  }

  async function refresh() {
    setError('')
    if (isPublic) await loadPublicTrip()
    else await loadTrips()
  }

  async function handleLogin(values) {
    setError('')
    try {
      const result = await request('/auth/login', {
        method: 'POST',
        body: JSON.stringify(values),
      })
      setActiveAccessToken(result.accessToken)
      setAdmin(result.admin)
      setToken(result.accessToken)
      toast.success('Signed in successfully.')
    } catch (issue) {
      toast.error(issue.message)
    }
  }

  async function submitModal(data) {
    setError('')
    try {
      if (modal.type === 'trip') {
        const membersIn = String(data.members || '').split('\n').map((name) => name.trim()).filter(Boolean).map((name) => ({ name }))
        const body = { name: data.name, destination: data.destination, startingLocation: data.startingLocation, startDate: data.startDate, endDate: data.endDate, description: data.description, memberCost: Number(data.memberCost), ...(modal.record ? {} : { members: membersIn }) }
        const updated = await request(modal.record ? `/trips/${trip._id}` : '/trips', {
          token, method: modal.record ? 'PATCH' : 'POST', body: JSON.stringify(body),
        })
        setTrip(updated)
      } else if (modal.type === 'member') {
        const url = `/trips/${trip._id}/members${modal.record ? `/${modal.record._id}` : ''}`
        await request(url, { token, method: modal.record ? 'PATCH' : 'POST', body: JSON.stringify(data) })
      } else {
        const kind = modal.type
        const url = `/trips/${trip._id}/${kind === 'expense' ? 'expenses' : 'contributions'}${modal.record ? `/${modal.record._id}` : ''}`
        await request(url, { token, method: modal.record ? 'PATCH' : 'POST', body: JSON.stringify(data) })
      }
      setModal(null)
      await refresh()
      const successMessage = modal.record ? 'Changes saved.' : modal.type === 'trip' ? 'Trip created.' : modal.type === 'member' ? 'Member added.' : modal.type === 'expense' ? 'Expense added.' : 'Payment recorded.'
      toast.success(successMessage)
    } catch (issue) {
      toast.error(issue.message)
    }
  }

  async function removeRecord(type, record) {
    toast.custom((item) => <div className="delete-confirm-toast" role="alertdialog" aria-label="Confirm deletion">
      <p>Delete {type === 'trip' ? 'this trip and all its records' : `this ${type}`}? This cannot be undone.</p>
      <div className="delete-confirm-actions">
        <button type="button" onClick={() => toast.dismiss(item.id)}>Cancel</button>
        <button type="button" className="confirm-delete-button" onClick={() => { toast.dismiss(item.id); void confirmRemoveRecord(type, record) }}>Delete</button>
      </div>
    </div>, { duration: Infinity })
  }

  async function confirmRemoveRecord(type, record) {
    try {
      if (type === 'trip') {
        await request(`/trips/${record._id}`, { token, method: 'DELETE' })
        setTrip(null)
        setShareUrl('')
      } else {
        const path = type === 'member' ? 'members' : type === 'expense' ? 'expenses' : 'contributions'
        await request(`/trips/${trip._id}/${path}/${record._id}`, { token, method: 'DELETE' })
      }
      await refresh()
      toast.success(`${type === 'trip' ? 'Trip' : type === 'member' ? 'Member' : type === 'expense' ? 'Expense' : 'Contribution'} deleted.`)
    } catch (issue) {
      toast.error(issue.message)
    }
  }

  async function manageShare(action) {
    try {
      if (action === 'generate') {
        const result = await request(`/trips/${trip._id}/share-link`, { token, method: 'POST' })
        setShareUrl(result.url)
        toast.success('Private trip link generated.')
      } else {
        await request(`/trips/${trip._id}/share-link`, { token, method: 'DELETE' })
        setShareUrl('')
        toast.success('Public link revoked.')
      }
    } catch (issue) { toast.error(issue.message) }
  }

  async function downloadReport() {
    try {
      const path = isPublic ? `/public/trips/${publicToken}/report.pdf` : `/trips/${trip._id}/report.pdf`
      const send = (authToken) => fetch(`${API_URL}${path}`, {
        credentials: 'include',
        headers: authToken ? { Authorization: `Bearer ${authToken}` } : {},
      })
      let response = await send(isAdmin ? activeAccessToken || token : null)
      if (isAdmin && response.status === 401) {
        try {
          const session = await renewAccessToken()
          setActiveAccessToken(session.accessToken)
          response = await send(session.accessToken)
        } catch (issue) {
          setActiveAccessToken(null)
          window.dispatchEvent(new Event('auth:expired'))
          throw issue
        }
      }
      if (!response.ok) {
        const result = await response.json().catch(() => ({}))
        throw new Error(result.message || 'Unable to create report')
      }
      const file = new File([await response.blob()], `${trip.name}-report.pdf`, { type: 'application/pdf' })
      const url = URL.createObjectURL(file)
      const anchor = document.createElement('a')
      anchor.href = url
      anchor.download = file.name
      document.body.appendChild(anchor)
      anchor.click()
      anchor.remove()
      window.setTimeout(() => URL.revokeObjectURL(url), 1000)
      toast.success('Report downloaded. Check your downloads.')
    } catch (issue) { toast.error(issue.message) }
  }

  async function copyShareLink() {
    try {
      await navigator.clipboard.writeText(shareUrl)
      toast.success('Private trip link copied.')
    } catch {
      toast.error('Copy failed. Select and copy the link manually.')
    }
  }

  function shareWhatsApp() {
    const url = isPublic ? window.location.href : shareUrl
    if (!url) {
      toast.error('Generate a private link before sharing this trip.')
      return
    }
    const message = `View the ${trip.name} trip expenses and report on Nizam's Tracker: ${url}`
    window.open(`https://wa.me/?text=${encodeURIComponent(message)}`, '_blank', 'noopener,noreferrer')
  }

  if (loading) return <div className="screen-message"><span className="brand-mark">N</span><p>Getting your trip ready…</p></div>
  if (isPublic && !trip) return <div className="screen-message"><span className="brand-mark">N</span><h1>Trip unavailable</h1><p>{error || 'This private link is invalid or has been revoked.'}</p></div>
  if (!isAdmin && !isPublic) {
    return <main className="login-page">
      <div className="login-aside">
        <div className="brand"><span className="brand-mark">N</span><span>Nizam's</span></div>
        <div className="login-copy"><span className="eyebrow">TRAVEL TOGETHER</span><h1>Good trips.<br /><em>Clear numbers.</em></h1><p>Keep every contribution, shared cost, and trip memory in one calm place.</p></div>
        <div className="login-footer"><span>Simple trip finances, made clearer.</span><span>01 — 04</span></div>
      </div>
      <section className="login-form-wrap">
        <form className="login-form" noValidate onSubmit={loginForm.handleSubmit(handleLogin, (errors) => toast.error(Object.values(errors)[0]?.message || 'Check the highlighted fields.'))}>
          <div className="mobile-brand brand"><span className="brand-mark">N</span><span>Nizam's</span></div>
          <span className="eyebrow">NIZAM'S ACCESS</span><h2>Welcome back</h2><p className="muted">Sign in to manage your trip details.</p>
          <Field label="Email"><input type="email" placeholder="you@example.com" autoComplete="username" aria-invalid={Boolean(loginForm.formState.errors.email)} {...loginForm.register('email', { required: 'Email is required.', pattern: { value: /^[^\s@]+@[^\s@]+\.[^\s@]+$/, message: 'Enter a valid email address.' } })} /><ValidationMessage message={loginForm.formState.errors.email?.message} /></Field>
          <Field label="Password"><input type="password" placeholder="Enter your password" autoComplete="current-password" aria-invalid={Boolean(loginForm.formState.errors.password)} {...loginForm.register('password', { required: 'Password is required.' })} /><ValidationMessage message={loginForm.formState.errors.password?.message} /></Field>
          <button className="button button-dark full-button" type="submit">Sign in <Icon name="arrow" /></button>
          <p className="login-note">Nizam's account only · New accounts are created securely on the server.</p>
        </form>
      </section>
    </main>
  }

  if (!trip && isAdmin) {
    return <main className="empty-admin">
      <header className="topbar"><div className="brand"><span className="brand-mark">N</span><span>Nizam's</span></div><button className="button button-quiet" onClick={logout}>Sign out</button></header>
      <div className="welcome-empty"><span className="eyebrow">YOUR TRAVEL LEDGER</span><h1>Make room for<br /><em>the good stuff.</em></h1><p>Create your first trip to start tracking shared costs and contributions.</p><button className="button button-dark" onClick={() => setModal({ type: 'trip' })}><Icon name="plus" /> Create your first trip</button></div>
      <Modal modal={modal} onClose={() => setModal(null)} onSubmit={submitModal} onNewTrip={() => setModal({ type: 'trip' })} />
    </main>
  }

  const nav = [
    { id: 'overview', label: 'Overview', icon: 'overview' },
    { id: 'expenses', label: 'Expenses', icon: 'expenses' },
    { id: 'members', label: 'Members', icon: 'members' },
    { id: 'calculator', label: 'Petrol calculator', icon: 'calculator' },
  ]

  return <div className="app-shell min-h-screen">
    <aside className="sidebar">
      <a className="brand" href={isPublic ? `/trip/${publicToken}` : '/'}><span className="brand-mark">N</span><span>Nizam's</span></a>
      <div className="sidebar-label">YOUR TRIP</div>
      <button className="trip-select" onClick={() => isAdmin && setModal({ type: 'trip-picker' })}>
        <span className="trip-avatar">{trip.name.slice(0, 1).toUpperCase()}</span><span className="trip-select-text"><strong>{trip.name}</strong><small>{trip.destination}</small></span>{isAdmin && <span className="chevron">⌄</span>}
      </button>
      {isAdmin && trips.length > 1 && <div className="trip-switcher">{trips.filter((item) => item._id !== trip._id).map((item) => <button key={item._id} onClick={() => selectTrip(item)}>{item.name}</button>)}</div>}
      <div className="sidebar-label nav-caption">WORKSPACE</div>
      <nav className="side-nav">{nav.map((item) => <button key={item.id} className={view === item.id ? 'active' : ''} onClick={() => setView(item.id)}><Icon name={item.icon} />{item.label}</button>)}</nav>
      <div className="sidebar-bottom">
        <div className="side-note"><span className="note-dot" /><span>{isPublic ? 'Shared trip view' : 'Your trip, in balance'}</span></div>
        {isAdmin ? <button className="account-button" onClick={logout}><span className="account-avatar">{admin?.email?.slice(0, 1).toUpperCase()}</span><span><strong>Nizam</strong><small>{admin?.email}</small></span><span className="signout">↗</span></button> : <a className="account-button" href="/"><span className="account-avatar">↗</span><span><strong>Trip dashboard</strong><small>Nizam's</small></span></a>}
      </div>
    </aside>

    <main className="main-panel">
      <header className="mobile-topbar">
        <a className="brand" href={isPublic ? `/trip/${publicToken}` : '/'}><span className="brand-mark">N</span><span>Nizam's</span></a>
        <span className="mobile-trip-name">{trip.name}</span>
      </header>
      <div className="content-wrap">
        {error && <div className="alert alert-inline">{error}<button onClick={() => setError('')} aria-label="Dismiss error"><Icon name="close" /></button></div>}

        {view === 'overview' && <Overview
          trip={trip} expenses={expenses} contributions={contributions} members={members}
          totalContributions={totalContributions} isAdmin={isAdmin}
          onAction={(type) => setModal({ type })}
          onEditTrip={() => setModal({ type: 'trip', record: trip })}
          onDeleteTrip={() => removeRecord('trip', trip)}
          onShare={() => manageShare('generate')} onRevoke={() => manageShare('revoke')}
          shareUrl={shareUrl} onCopy={copyShareLink} onReport={downloadReport} onWhatsApp={shareWhatsApp}
          onNavigate={setView}
        />}
        {view === 'expenses' && <ExpensesPage trip={trip} expenses={expenses} isAdmin={isAdmin} onAction={(type, record) => setModal({ type, record })} onDelete={(record) => removeRecord('expense', record)} />}
        {view === 'members' && <MembersPage trip={trip} members={members} totalContributions={totalContributions} contributions={contributions} isAdmin={isAdmin} onAction={(type, record) => setModal({ type, record })} onDelete={(record) => removeRecord('member', record)} onContribution={(record) => setModal({ type: 'contribution', record })} onDeleteContribution={(record) => removeRecord('contribution', record)} />}
        {view === 'calculator' && <Calculator calc={calc} setCalc={setCalc} trip={trip} />}
      </div>
      <nav className="mobile-nav">{nav.map((item) => <button key={item.id} className={view === item.id ? 'active' : ''} onClick={() => setView(item.id)}><Icon name={item.icon} /><span>{item.id === 'calculator' ? 'Fuel' : item.label}</span></button>)}</nav>
    </main>
    <Modal modal={modal} trip={trip} members={members} totalContributions={totalContributions} trips={trips} onSelectTrip={selectTrip} onClose={() => setModal(null)} onSubmit={submitModal} onNewTrip={() => setModal({ type: 'trip' })} />
  </div>
}

function PageHeading({ eyebrow, title, description, children }) {
  return <div className="page-heading"><div><span className="eyebrow">{eyebrow}</span><h1>{title}</h1>{description && <p>{description}</p>}</div>{children && <div className="heading-actions">{children}</div>}</div>
}

function Overview({ trip, expenses, contributions, members, totalContributions, isAdmin, onAction, onEditTrip, onDeleteTrip, onShare, onRevoke, shareUrl, onCopy, onReport, onWhatsApp, onNavigate }) {
  const recent = useMemo(() => [...expenses].sort((a, b) => new Date(b.date) - new Date(a.date)), [expenses])
  const categoryEntries = Object.entries(trip.categoryTotals || {}).sort((a, b) => b[1] - a[1])
  const formatRange = `${dateLabel(trip.startDate)} — ${dateLabel(trip.endDate)}`
  const memberCost = trip.memberCost ?? DEFAULT_MEMBER_COST
  const [recentPage, setRecentPage] = useState(1)
  const [categoryPage, setCategoryPage] = useState(1)
  const [contributorPage, setContributorPage] = useState(1)
  const recentPageSize = 4
  const categoryPageSize = 5
  const contributorPageSize = 5
  const recentPageCount = Math.max(1, Math.ceil(recent.length / recentPageSize))
  const categoryPageCount = Math.max(1, Math.ceil(categoryEntries.length / categoryPageSize))
  const contributorPageCount = Math.max(1, Math.ceil(members.length / contributorPageSize))
  const currentRecentPage = Math.min(recentPage, recentPageCount)
  const currentCategoryPage = Math.min(categoryPage, categoryPageCount)
  const currentContributorPage = Math.min(contributorPage, contributorPageCount)
  return <>
    <PageHeading eyebrow={formatRange} title={trip.name} description={`${trip.startingLocation ? `${trip.startingLocation} to ` : ''}${trip.destination}${trip.description ? ` · ${trip.description}` : ''}`}>
      {isAdmin && <button className="button button-outline" onClick={onEditTrip}>Edit trip</button>}
      <button className="button button-dark" onClick={onReport}><Icon name="download" /> Trip report</button>
    </PageHeading>
    <section className="summary-grid">
      <SummaryCard label="Total fixed cost" value={money(memberCost * members.length)} detail={`${money(memberCost)} × ${members.length} members`} icon="₹" tone="blue" />
      <SummaryCard label="Total collected" value={money(trip.totalCollected)} detail="Member contributions" icon="↗" tone="green" />
      <SummaryCard label="Total expenses" value={money(trip.totalExpenses)} detail={`${trip.expenses?.length || 0} recorded expenses`} icon="↘" tone="peach" />
      <SummaryCard label="Remaining cash" value={money(trip.remainingBalance)} detail="Collected minus expenses" icon="=" tone="cream" />
      <SummaryCard label="Trip members" value={members.length} detail={`${contributions.length} contributions`} icon="○" tone="blue" />
    </section>
    <div className="dashboard-grid">
      <section className="panel expense-panel">
        <div className="panel-heading"><div><span className="eyebrow">THE LEDGER</span><h2>Recent expenses</h2></div><button className="text-button" onClick={() => onNavigate('expenses')}>View all <Icon name="arrow" /></button></div>
        {recent.length ? <><div className="expense-list compact">{recent.slice((currentRecentPage - 1) * recentPageSize, currentRecentPage * recentPageSize).map((expense) => <ExpenseRow key={expense._id} expense={expense} />)}</div><Pagination page={currentRecentPage} pageCount={recentPageCount} totalItems={recent.length} pageSize={recentPageSize} onPageChange={setRecentPage} /></> : <Empty title="Nothing spent yet" text={isAdmin ? 'Add your first trip expense to get started.' : 'The trip expense history will appear here.'} action={isAdmin && <button className="button button-light" onClick={() => onAction('expense')}><Icon name="plus" /> Add expense</button>} />}
        {isAdmin && expenses.length > 0 && <button className="inline-add" onClick={() => onAction('expense')}><Icon name="plus" /> Add an expense</button>}
      </section>
      <section className="panel category-panel">
        <div className="panel-heading"><div><span className="eyebrow">WHERE IT WENT</span><h2>Spending breakdown</h2></div><span className="panel-total">{money(trip.totalExpenses)}</span></div>
        {categoryEntries.length ? <><div className="category-list">{categoryEntries.slice((currentCategoryPage - 1) * categoryPageSize, currentCategoryPage * categoryPageSize).map(([category, amount], index) => <div className="category-item" key={category}><div className="category-meta"><span><i className={`category-dot dot-${index % 5}`} />{category}</span><strong>{money(amount)}</strong></div><div className="progress-track"><span style={{ width: `${trip.totalExpenses ? amount / trip.totalExpenses * 100 : 0}%` }} className={`progress-fill fill-${index % 5}`} /></div></div>)}</div><Pagination page={currentCategoryPage} pageCount={categoryPageCount} totalItems={categoryEntries.length} pageSize={categoryPageSize} onPageChange={setCategoryPage} /></> : <div className="category-empty">Category totals appear as you add expenses.</div>}
      </section>
      <section className="panel contribution-panel">
        <div className="panel-heading"><div><span className="eyebrow">THE GROUP</span><h2>Contributions</h2></div>{isAdmin && <button className="icon-button" aria-label="Record contribution" onClick={() => onAction('contribution')}><Icon name="plus" /></button>}</div>
        {members.length ? <><div className="member-list">{members.slice((currentContributorPage - 1) * contributorPageSize, currentContributorPage * contributorPageSize).map((member) => {
          const record = totalContributions.find((item) => item.memberId === member._id)
          const paid = record?.amount || 0
          const remaining = Math.max(memberCost - paid, 0)
          return <div className="member-line" key={member._id}><span className="member-avatar">{member.name.slice(0, 1).toUpperCase()}</span><span className="member-info"><strong>{member.name}</strong><small>Paid {money(paid)} of {money(memberCost)}</small></span><strong>{remaining ? `${money(remaining)} left` : 'Paid in full'}</strong></div>
        })}</div><Pagination page={currentContributorPage} pageCount={contributorPageCount} totalItems={members.length} pageSize={contributorPageSize} onPageChange={setContributorPage} /></> : <Empty title="No members yet" text="Add your travel group to begin tracking contributions." action={isAdmin && <button className="button button-light" onClick={() => onAction('member')}><Icon name="plus" /> Add member</button>} />}
        {members.length > 5 && <button className="text-button member-more" onClick={() => onNavigate('members')}>See all members <Icon name="arrow" /></button>}
      </section>
      <section className="panel share-panel">
        <div className="share-art" aria-hidden="true"><span>↗</span><i /><b /></div>
        <span className="eyebrow">{isAdmin ? 'SHARE WITH YOUR GROUP' : 'A TRIP TO REMEMBER'}</span>
        <h2>{isAdmin ? 'Keep everyone in the loop.' : 'Everything in one place.'}</h2>
        <p>{isAdmin ? 'Shared links remain active until you revoke them.' : 'This is a read-only trip dashboard shared by Nizam.'}</p>
        {isAdmin && <div className="share-actions"><button className="button button-dark" onClick={onShare}><Icon name="share" /> Generate link</button><button className="text-button revoke-button" onClick={onRevoke}>Revoke all shared links</button></div>}
        {isAdmin && shareUrl && <div className="share-url"><span>{shareUrl}</span><button onClick={onCopy}>Copy</button><button onClick={onWhatsApp}>WhatsApp</button></div>}
        {!isAdmin && <div className="share-actions"><button className="button button-outline" onClick={onReport}><Icon name="download" /> Download trip report</button><button className="text-button" onClick={onWhatsApp}>Share on WhatsApp ↗</button></div>}
      </section>
    </div>
    {isAdmin && <div className="danger-row"><span>Delete this trip and its financial records</span><button onClick={onDeleteTrip}>Delete trip</button></div>}
  </>
}

function SummaryCard({ label, value, detail, icon, tone }) {
  return <article className={`summary-card tone-${tone}`}><div className="summary-top"><span>{label}</span><span className="summary-icon">{icon}</span></div><strong>{value}</strong><small>{detail}</small></article>
}

function ExpenseRow({ expense, actions }) {
  const name = expense.paidBy?.name
  return <div className="expense-row"><span className={`expense-symbol sym-${expense.category === 'Petrol' ? 'fuel' : expense.category === 'Food' ? 'food' : 'other'}`}>{expense.category === 'Petrol' ? '↗' : expense.category === 'Food' ? '✳' : '○'}</span><span className="expense-description"><strong>{expense.title}</strong><small>{expense.category}{name ? ` · ${name}` : ''} · {dateLabel(expense.date)}</small></span><strong className="expense-amount">{money(expense.amount)}</strong>{actions}</div>
}

function ExpensesPage({ trip, expenses, isAdmin, onAction, onDelete }) {
  const [page, setPage] = useState(1)
  const pageSize = 10
  const sortedExpenses = useMemo(() => [...expenses].sort((a, b) => new Date(b.date) - new Date(a.date)), [expenses])
  const pageCount = Math.max(1, Math.ceil(sortedExpenses.length / pageSize))
  const currentPage = Math.min(page, pageCount)
  return <>
    <PageHeading eyebrow="TRIP LEDGER" title="Expenses" description="Every shared cost, all in one place.">
      {isAdmin && <button className="button button-dark" onClick={() => onAction('expense')}><Icon name="plus" /> Add expense</button>}
    </PageHeading>
    <div className="list-summary"><span>{expenses.length} {expenses.length === 1 ? 'expense' : 'expenses'}</span><strong>{money(trip.totalExpenses)}</strong></div>
    {expenses.length ? <section className="panel full-list"><div className="expense-list">{sortedExpenses.slice((currentPage - 1) * pageSize, currentPage * pageSize).map((expense) => <ExpenseRow key={expense._id} expense={expense} actions={isAdmin && <span className="row-actions"><button onClick={() => onAction('expense', expense)}>Edit</button><button onClick={() => onDelete(expense)}>Delete</button></span>} />)}</div><Pagination page={currentPage} pageCount={pageCount} totalItems={sortedExpenses.length} pageSize={pageSize} onPageChange={setPage} /></section> : <div className="panel"><Empty title="Your ledger is clear" text={isAdmin ? 'Start by adding an expense from the trip.' : 'Expenses will appear here when they are recorded.'} /></div>}
  </>
}

function MembersPage({ trip, members, totalContributions, contributions, isAdmin, onAction, onDelete, onContribution, onDeleteContribution }) {
  const pageSize = 10
  const memberCost = trip.memberCost ?? DEFAULT_MEMBER_COST
  const [memberPage, setMemberPage] = useState(1)
  const [contributionPage, setContributionPage] = useState(1)
  const defaultFilters = { memberId: '', minAmount: '', maxAmount: '', fromDate: '', toDate: '' }
  const [paymentFilters, setPaymentFilters] = useState(defaultFilters)
  const filterForm = useForm({ defaultValues: defaultFilters, mode: 'onSubmit' })
  const { register: registerFilter, handleSubmit: handleFilterSubmit, formState: { errors: filterErrors }, getValues, reset: resetFilters } = filterForm
  const sortedContributions = useMemo(() => [...contributions].sort((a, b) => new Date(b.date) - new Date(a.date)), [contributions])
  const filteredContributions = useMemo(() => {
    if (!isAdmin) return sortedContributions
    return sortedContributions.filter((item) => {
      const amount = Number(item.amount)
      const date = String(item.date).slice(0, 10)
      return (!paymentFilters.memberId || idOf(item.member) === paymentFilters.memberId)
        && (!paymentFilters.minAmount || amount >= Number(paymentFilters.minAmount))
        && (!paymentFilters.maxAmount || amount <= Number(paymentFilters.maxAmount))
        && (!paymentFilters.fromDate || date >= paymentFilters.fromDate)
        && (!paymentFilters.toDate || date <= paymentFilters.toDate)
    })
  }, [isAdmin, paymentFilters, sortedContributions])
  const memberPageCount = Math.max(1, Math.ceil(members.length / pageSize))
  const contributionPageCount = Math.max(1, Math.ceil(filteredContributions.length / pageSize))
  const currentMemberPage = Math.min(memberPage, memberPageCount)
  const currentContributionPage = Math.min(contributionPage, contributionPageCount)
  const filteredTotal = filteredContributions.reduce((sum, item) => sum + item.amount, 0)
  function applyPaymentFilters(values) {
    setPaymentFilters(values)
    setContributionPage(1)
  }
  function clearPaymentFilters() {
    resetFilters(defaultFilters)
    setPaymentFilters(defaultFilters)
    setContributionPage(1)
  }
  return <>
    <PageHeading eyebrow="YOUR TRAVEL GROUP" title="Members" description={`Fixed trip cost: ${money(memberCost)} per member. See each member’s payments and remaining balance.`}>
      {isAdmin && <><button className="button button-outline" onClick={() => onAction('member')}><Icon name="plus" /> Add member</button><button className="button button-dark" onClick={() => onAction('contribution')}><Icon name="plus" /> Record payment</button></>}
    </PageHeading>
    <section className="panel full-list">
      <div className="panel-heading"><div><span className="eyebrow">THE GROUP</span><h2>{members.length} {members.length === 1 ? 'member' : 'members'}</h2></div></div>
      {members.length ? <div className="member-list member-list-large">{members.slice((currentMemberPage - 1) * pageSize, currentMemberPage * pageSize).map((member) => {
        const contribution = totalContributions.find((item) => item.memberId === member._id)
        const paid = contribution?.amount || 0
        const remaining = Math.max(memberCost - paid, 0)
        return <div className="member-line" key={member._id}><span className="member-avatar">{member.name.slice(0, 1).toUpperCase()}</span><span className="member-info"><strong>{member.name}</strong><small>{member.phone || member.description || 'Trip member'} · Paid {money(paid)} of {money(memberCost)}</small></span><strong>{remaining ? `${money(remaining)} left` : 'Paid in full'}</strong>{isAdmin && <span className="row-actions"><button onClick={() => onAction('member', member)}>Edit</button><button onClick={() => onDelete(member)}>Remove</button></span>}</div>
      })}</div> : <Empty title="No members added" text="Add your travel group to begin tracking contributions." />}
      {members.length > 0 && <Pagination page={currentMemberPage} pageCount={memberPageCount} totalItems={members.length} pageSize={pageSize} onPageChange={setMemberPage} />}
    </section>
    <section className="panel full-list contribution-history">
      <div className="panel-heading"><div><span className="eyebrow">PAYMENT HISTORY</span><h2>Contributions</h2></div><strong className="panel-total">{isAdmin ? 'Filtered total' : 'Total payments'} {money(filteredTotal)}</strong></div>
      {isAdmin && <form className="payment-filters" noValidate onSubmit={handleFilterSubmit(applyPaymentFilters, (invalid) => toast.error(Object.values(invalid)[0]?.message || 'Check the filter values.'))}>
        <Field label="Member name"><select {...registerFilter('memberId')}><option value="">All members</option>{members.map((member) => <option key={member._id} value={member._id}>{member.name}</option>)}</select></Field>
        <Field label="Minimum amount (₹)"><input type="number" min="0" step="0.01" aria-invalid={Boolean(filterErrors.minAmount)} {...registerFilter('minAmount', { validate: (value) => {
          if (!value) return true
          if (!Number.isFinite(Number(value)) || Number(value) < 0) return 'Enter a valid minimum amount.'
          return !getValues('maxAmount') || Number(value) <= Number(getValues('maxAmount')) || 'Minimum amount cannot exceed maximum amount.'
        }, deps: ['maxAmount'] })} /><ValidationMessage message={filterErrors.minAmount?.message} /></Field>
        <Field label="Maximum amount (₹)"><input type="number" min="0" step="0.01" aria-invalid={Boolean(filterErrors.maxAmount)} {...registerFilter('maxAmount', { validate: (value) => {
          if (!value) return true
          if (!Number.isFinite(Number(value)) || Number(value) < 0) return 'Enter a valid maximum amount.'
          return !getValues('minAmount') || Number(value) >= Number(getValues('minAmount')) || 'Maximum amount cannot be less than minimum amount.'
        } })} /><ValidationMessage message={filterErrors.maxAmount?.message} /></Field>
        <Field label="From date"><input type="date" aria-invalid={Boolean(filterErrors.fromDate)} {...registerFilter('fromDate', { validate: (value) => !value || !getValues('toDate') || value <= getValues('toDate') || 'From date must be on or before the end date.', deps: ['toDate'] })} /><ValidationMessage message={filterErrors.fromDate?.message} /></Field>
        <Field label="To date"><input type="date" aria-invalid={Boolean(filterErrors.toDate)} {...registerFilter('toDate', { validate: (value) => !value || !getValues('fromDate') || value >= getValues('fromDate') || 'To date cannot be before the from date.' })} /><ValidationMessage message={filterErrors.toDate?.message} /></Field>
        <div className="payment-filter-actions"><button type="submit" className="button button-light">Filter</button><button type="button" className="button button-outline" onClick={clearPaymentFilters}>Clear</button></div>
      </form>}
      {filteredContributions.length ? <div className="expense-list">{filteredContributions.slice((currentContributionPage - 1) * pageSize, currentContributionPage * pageSize).map((item) => <div className="expense-row" key={item._id}><span className="expense-symbol sym-contribution">↗</span><span className="expense-description"><strong>{item.member?.name || 'Trip member'}</strong><small>{item.description || 'Contribution'} · {dateLabel(item.date)}</small></span><strong className="expense-amount">{money(item.amount)}</strong>{isAdmin && <span className="row-actions"><button onClick={() => onContribution({ ...item, member: idOf(item.member) })}>Edit</button><button onClick={() => onDeleteContribution(item)}>Delete</button></span>}</div>)}</div> : <Empty title={contributions.length && isAdmin ? 'No matching payments' : 'No payments recorded'} text={contributions.length && isAdmin ? 'Try changing or clearing the filters.' : 'Individual contribution history will show here.'} action={isAdmin && contributions.length > 0 && <button className="button button-light" onClick={clearPaymentFilters}>Clear filters</button>} />}
      {filteredContributions.length > 0 && <Pagination page={currentContributionPage} pageCount={contributionPageCount} totalItems={filteredContributions.length} pageSize={pageSize} onPageChange={setContributionPage} />}
    </section>
  </>
}

function Pagination({ page, pageCount, totalItems, pageSize, onPageChange }) {
  const firstPage = Math.max(1, Math.min(page - 1, pageCount - 3))
  const pages = Array.from({ length: Math.min(4, pageCount) }, (_, index) => firstPage + index)
  const firstItem = (page - 1) * pageSize + 1
  const lastItem = Math.min(page * pageSize, totalItems)
  return <nav className="pagination" aria-label="Pagination">
    <span className="pagination-status">Showing {firstItem}–{lastItem} of {totalItems}</span>
    <div className="pagination-controls">
      <button type="button" aria-label="Previous page" disabled={page === 1} onClick={() => onPageChange(page - 1)}>‹</button>
      {pages.map((item) => <button type="button" key={item} aria-label={`Page ${item}`} aria-current={page === item ? 'page' : undefined} className={page === item ? 'active' : ''} onClick={() => onPageChange(item)}>{item}</button>)}
      <button type="button" aria-label="Next page" disabled={page === pageCount} onClick={() => onPageChange(page + 1)}>›</button>
    </div>
  </nav>
}

function Calculator({ calc, setCalc, trip }) {
  const { control, register, formState: { errors } } = useForm({ values: calc, mode: 'onChange' })
  const values = useWatch({ control })
  const petrol = useMemo(() => {
    const distance = Number(values.distance)
    const mileage = Number(values.mileage)
    const price = Number(values.price)
    const people = Number(values.people)
    if (!distance || !mileage || !price || Object.keys(errors).length) return null
    const litres = distance / mileage
    const cost = litres * price
    return { litres, cost, perPerson: cost / people }
  }, [errors, values])
  function numberField(field, rules) {
    const registered = register(field, rules)
    return {
      ...registered,
      onChange: (event) => {
        registered.onChange(event)
        setCalc((current) => ({ ...current, [field]: event.target.value }))
      },
    }
  }
  return <>
    <PageHeading eyebrow="PLAN THE DRIVE" title="Petrol calculator" description="Estimate fuel cost for your journey. This does not change trip expenses." />
    <div className="calculator-layout">
      <section className="panel calculator-form">
        <div className="panel-heading"><div><span className="eyebrow">YOUR JOURNEY</span><h2>Enter the details</h2></div><span className="fuel-icon">↗</span></div>
        <Field label="Total distance"><input type="number" min="1" step="1" placeholder="e.g. 240" aria-invalid={Boolean(errors.distance)} {...numberField('distance', { required: 'Enter the trip distance.', min: { value: 1, message: 'Distance must be at least 1 km.' }, validate: (value) => Number.isFinite(Number(value)) || 'Enter a valid distance.' })} /><small className="unit">kilometres</small><ValidationMessage message={errors.distance?.message} /></Field>
        <Field label="Vehicle mileage"><input type="number" min="0.1" step="0.1" placeholder="e.g. 18" aria-invalid={Boolean(errors.mileage)} {...numberField('mileage', { required: 'Enter the vehicle mileage.', min: { value: 0.1, message: 'Mileage must be greater than zero.' }, validate: (value) => Number.isFinite(Number(value)) || 'Enter a valid mileage.' })} /><small className="unit">km per litre</small><ValidationMessage message={errors.mileage?.message} /></Field>
        <Field label="Petrol price"><input type="number" min="0.1" step="0.01" placeholder="e.g. 105" aria-invalid={Boolean(errors.price)} {...numberField('price', { required: 'Enter the petrol price.', min: { value: 0.1, message: 'Petrol price must be greater than zero.' }, validate: (value) => Number.isFinite(Number(value)) || 'Enter a valid price.' })} /><small className="unit">per litre</small><ValidationMessage message={errors.price?.message} /></Field>
        <Field label="People sharing the cost"><input type="number" min="1" max="100" step="1" aria-invalid={Boolean(errors.people)} {...numberField('people', { required: 'Enter the number of people.', min: { value: 1, message: 'At least 1 person is required.' }, max: { value: 100, message: 'The maximum is 100 people.' }, validate: (value) => Number.isInteger(Number(value)) || 'Enter a whole number of people.' })} /><ValidationMessage message={errors.people?.message} /></Field>
      </section>
      <section className="calculator-result">
        <span className="eyebrow">ESTIMATED FUEL COST</span>
        <div className="result-amount">{petrol ? money(petrol.cost) : '₹ —'}</div>
        <p>Approximate total petrol spend</p>
        <div className="result-divider" />
        <div className="result-stat"><span>Fuel required</span><strong>{petrol ? `${petrol.litres.toFixed(1)} L` : '—'}</strong></div>
        <div className="result-stat"><span>Cost per person</span><strong>{petrol ? money(petrol.perPerson) : '—'}</strong></div>
        <div className="result-footnote">{trip.destination ? `For your ${trip.destination} trip` : 'Estimate only · actual costs may vary'}</div>
      </section>
    </div>
  </>
}

function Modal({ modal, trip, members = [], totalContributions = [], trips = [], onSelectTrip, onClose, onSubmit, onNewTrip }) {
  const record = modal?.record || EMPTY_RECORD
  const form = useForm({ mode: 'onTouched' })
  const { register, handleSubmit, formState: { errors }, reset, getValues } = form
  const paymentMemberId = useWatch({ control: form.control, name: 'member' })
  const paymentAmount = useWatch({ control: form.control, name: 'amount' })
  const memberCost = trip?.memberCost ?? DEFAULT_MEMBER_COST
  const paidTotal = totalContributions.find((item) => item.memberId === paymentMemberId)?.amount || 0
  const originalPayment = modal?.type === 'contribution' && idOf(record.member) === paymentMemberId ? Number(record.amount || 0) : 0
  const paidBeforePayment = Math.max(paidTotal - originalPayment, 0)
  const currentDue = Math.max(memberCost - paidBeforePayment, 0)
  const nextPaymentAmount = Number(paymentAmount)
  const dueAfterPayment = Math.max(memberCost - paidBeforePayment - (Number.isFinite(nextPaymentAmount) ? nextPaymentAmount : 0), 0)
  useEffect(() => {
    reset({
      name: record.name || '',
      destination: record.destination || '',
      startingLocation: record.startingLocation || '',
      startDate: record.startDate ? new Date(record.startDate).toISOString().slice(0, 10) : today(),
      endDate: record.endDate ? new Date(record.endDate).toISOString().slice(0, 10) : today(),
      description: record.description || '',
      memberCost: record.memberCost ?? DEFAULT_MEMBER_COST,
      members: '',
      phone: record.phone || '',
      title: record.title || '',
      category: record.category || 'Petrol',
      amount: record.amount ?? '',
      paidBy: idOf(record.paidBy) || '',
      date: record.date ? new Date(record.date).toISOString().slice(0, 10) : today(),
      member: idOf(record.member) || '',
    })
  }, [modal, record, reset])
  if (!modal) return null
  if (modal.type === 'trip-picker') return <div className="modal-backdrop" onMouseDown={(event) => event.target === event.currentTarget && onClose()}><section className="modal-card"><div className="modal-heading"><div><span className="eyebrow">YOUR TRIPS</span><h2>Switch trip</h2></div><button className="icon-button" onClick={onClose}><Icon name="close" /></button></div>{trips.map((item) => <button className="trip-option" key={item._id} onClick={() => { onSelectTrip(item); onClose() }}><span className="trip-avatar">{item.name.slice(0, 1)}</span><span><strong>{item.name}</strong><small>{item.destination}</small></span></button>)}<button className="button button-light full-button" onClick={onNewTrip}>Create another trip</button></section></div>
  const isEdit = Boolean(modal.record)
  const title = modal.type === 'trip' ? isEdit ? 'Edit trip details' : 'Create a trip' : modal.type === 'member' ? isEdit ? 'Edit member' : 'Add a member' : modal.type === 'expense' ? isEdit ? 'Edit expense' : 'Add an expense' : isEdit ? 'Edit contribution' : 'Record a contribution'
  return <div className="modal-backdrop" onMouseDown={(event) => event.target === event.currentTarget && onClose()}><form className="modal-card" noValidate onSubmit={handleSubmit(onSubmit, (invalid) => toast.error(Object.values(invalid)[0]?.message || 'Check the highlighted fields.'))}>
    <div className="modal-heading"><div><span className="eyebrow">{modal.type === 'trip' ? 'TRIP DETAILS' : modal.type === 'member' ? 'TRAVEL GROUP' : 'TRIP LEDGER'}</span><h2>{title}</h2></div><button className="icon-button" type="button" onClick={onClose} aria-label="Close dialog"><Icon name="close" /></button></div>
    {modal.type === 'trip' && <>
      <Field label="Trip name"><input maxLength="120" placeholder="e.g. Weekend in the hills" aria-invalid={Boolean(errors.name)} {...register('name', { required: 'Trip name is required.', validate: (value) => Boolean(value.trim()) || 'Trip name cannot be blank.', maxLength: { value: 120, message: 'Use 120 characters or fewer.' } })} /><ValidationMessage message={errors.name?.message} /></Field>
      <div className="field-row"><Field label="Destination"><input maxLength="120" placeholder="Destination" aria-invalid={Boolean(errors.destination)} {...register('destination', { required: 'Destination is required.', validate: (value) => Boolean(value.trim()) || 'Destination cannot be blank.', maxLength: { value: 120, message: 'Use 120 characters or fewer.' } })} /><ValidationMessage message={errors.destination?.message} /></Field><Field label="Starting location"><input maxLength="120" placeholder="Optional" aria-invalid={Boolean(errors.startingLocation)} {...register('startingLocation', { maxLength: { value: 120, message: 'Use 120 characters or fewer.' } })} /><ValidationMessage message={errors.startingLocation?.message} /></Field></div>
      <Field label="Fixed trip cost per member (₹)"><input type="number" min="0.01" step="0.01" aria-invalid={Boolean(errors.memberCost)} {...register('memberCost', { required: 'Fixed cost per member is required.', validate: (value) => Number.isFinite(Number(value)) && Number(value) >= 0.01 || 'Enter a fixed cost greater than zero.' })} /><ValidationMessage message={errors.memberCost?.message} /></Field>
      <div className="field-row"><Field label="Start date"><input type="date" aria-invalid={Boolean(errors.startDate)} {...register('startDate', { required: 'Start date is required.', validate: (value) => !getValues('endDate') || value <= getValues('endDate') || 'Start date must be on or before the end date.' })} /><ValidationMessage message={errors.startDate?.message} /></Field><Field label="End date"><input type="date" aria-invalid={Boolean(errors.endDate)} {...register('endDate', { required: 'End date is required.', validate: (value) => !getValues('startDate') || value >= getValues('startDate') || 'End date cannot be before the start date.' })} /><ValidationMessage message={errors.endDate?.message} /></Field></div>
      <Field label="Description"><textarea rows="2" maxLength="2000" placeholder="What are you planning?" aria-invalid={Boolean(errors.description)} {...register('description', { maxLength: { value: 2000, message: 'Use 2000 characters or fewer.' } })} /><ValidationMessage message={errors.description?.message} /></Field>
      {!isEdit && <Field label="Members (one name per line)"><textarea rows="3" maxLength="5000" placeholder={'Alex\\nSam\\nJordan'} aria-invalid={Boolean(errors.members)} {...register('members', { maxLength: { value: 5000, message: 'Use 5000 characters or fewer.' }, validate: (value) => String(value).split('\n').every((name) => name.trim().length <= 100) || 'Each member name must be 100 characters or fewer.' })} /><ValidationMessage message={errors.members?.message} /></Field>}
    </>}
    {modal.type === 'member' && <>
      <Field label="Full name"><input maxLength="100" placeholder="Member's name" aria-invalid={Boolean(errors.name)} {...register('name', { required: 'Member name is required.', validate: (value) => Boolean(value.trim()) || 'Member name cannot be blank.', maxLength: { value: 100, message: 'Use 100 characters or fewer.' } })} /><ValidationMessage message={errors.name?.message} /></Field>
      <Field label="Phone number (optional)"><input type="tel" maxLength="30" placeholder="+91 00000 00000" aria-invalid={Boolean(errors.phone)} {...register('phone', { maxLength: { value: 30, message: 'Use 30 characters or fewer.' }, validate: (value) => !value || /^[+()0-9.\-\s]+$/.test(value) || 'Use digits, spaces, +, parentheses, dots, or hyphens.' })} /><ValidationMessage message={errors.phone?.message} /></Field>
      <Field label="Description (optional)"><input maxLength="500" placeholder="A short note" aria-invalid={Boolean(errors.description)} {...register('description', { maxLength: { value: 500, message: 'Use 500 characters or fewer.' } })} /><ValidationMessage message={errors.description?.message} /></Field>
    </>}
    {modal.type === 'expense' && <>
      <Field label="Expense title"><input maxLength="120" placeholder="e.g. Highway fuel stop" aria-invalid={Boolean(errors.title)} {...register('title', { required: 'Expense title is required.', validate: (value) => Boolean(value.trim()) || 'Expense title cannot be blank.', maxLength: { value: 120, message: 'Use 120 characters or fewer.' } })} /><ValidationMessage message={errors.title?.message} /></Field>
      <div className="field-row"><Field label="Category"><select aria-invalid={Boolean(errors.category)} {...register('category', { required: 'Choose a category.' })}>{CATEGORIES.map((category) => <option key={category}>{category}</option>)}</select><ValidationMessage message={errors.category?.message} /></Field><Field label="Amount (₹)"><input type="number" min="0.01" step="0.01" placeholder="0.00" aria-invalid={Boolean(errors.amount)} {...register('amount', { required: 'Amount is required.', validate: (value) => Number.isFinite(Number(value)) && Number(value) >= 0.01 || 'Enter an amount greater than zero.' })} /><ValidationMessage message={errors.amount?.message} /></Field></div>
      <div className="field-row"><Field label="Paid by (optional)"><select {...register('paidBy')}><option value="">Not specified</option>{members.map((member) => <option key={member._id} value={member._id}>{member.name}</option>)}</select></Field><Field label="Date"><input type="date" aria-invalid={Boolean(errors.date)} {...register('date', { required: 'Date is required.' })} /><ValidationMessage message={errors.date?.message} /></Field></div>
      <Field label="Description"><input maxLength="1000" placeholder="Add a note (optional)" aria-invalid={Boolean(errors.description)} {...register('description', { maxLength: { value: 1000, message: 'Use 1000 characters or fewer.' } })} /><ValidationMessage message={errors.description?.message} /></Field>
    </>}
    {modal.type === 'contribution' && <>
      <Field label="Member"><select aria-invalid={Boolean(errors.member)} {...register('member', { required: 'Select a member.' })}><option value="" disabled>Select a member</option>{members.map((member) => <option key={member._id} value={member._id}>{member.name}</option>)}</select><ValidationMessage message={errors.member?.message} /></Field>
      <div className="field-row"><Field label="Payment amount (₹)"><input type="number" min="0.01" step="0.01" placeholder="0.00" aria-invalid={Boolean(errors.amount)} {...register('amount', { required: 'Amount is required.', validate: (value) => Number.isFinite(Number(value)) && Number(value) >= 0.01 || 'Enter an amount greater than zero.' })} /><ValidationMessage message={errors.amount?.message} /></Field><Field label="Date"><input type="date" aria-invalid={Boolean(errors.date)} {...register('date', { required: 'Date is required.' })} /><ValidationMessage message={errors.date?.message} /></Field></div>
      {paymentMemberId && <small className="payment-balance-note">Current due: {money(currentDue)}{paymentAmount ? ` · After this payment: ${money(dueAfterPayment)} remaining` : ''}</small>}
      <Field label="Description"><input maxLength="1000" placeholder="Add a note (optional)" aria-invalid={Boolean(errors.description)} {...register('description', { maxLength: { value: 1000, message: 'Use 1000 characters or fewer.' } })} /><ValidationMessage message={errors.description?.message} /></Field>
    </>}
    <div className="modal-actions"><button type="button" className="button button-outline" onClick={onClose}>Cancel</button><button type="submit" className="button button-dark">{isEdit ? 'Save changes' : modal.type === 'trip' ? 'Create trip' : 'Save record'}</button></div>
  </form></div>
}

export default App
