
import {
  Activity,
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  CircleDollarSign,
  Clock,
  Cloud,
  Cpu,
  Database,
  FileCheck,
  HardDrive,
  LayoutDashboard,
  Loader2,
  RefreshCw,
  Search,
  Server,
  ShieldCheck,
  X,
  XCircle,
  Zap
} from 'lucide-react';
import type { ReactNode } from 'react';
import { useEffect, useMemo, useState } from 'react';

import './App.css';
import CostIntelligence from './CostIntelligence';

// --------------------------------------------------
// TYPES
// --------------------------------------------------

type Account = {
  account_id: string;
  provider: string;
  region: string;
  connection_mode?: string;
};

type EC2Instance = {
  instance_id: string;
  name?: string;
  instance_type?: string;
  state: string;
  region?: string;
};

type EBSVolume = {
  volume_id: string;
  size_gb?: number;
  size?: number;
  volume_type?: string;
  state: string;
};

type ECSService = {
  service_name?: string;
  name?: string;
  cluster_name?: string;
  desired_count?: number;
  running_count?: number;
  launch_type?: string;
};

type Resources = {
  ec2: EC2Instance[];
  ebs: EBSVolume[];
  ecs: ECSService[];
};

type Discovery = {
  account: Account;
  summary: {
    ec2_instances: number;
    ebs_volumes: number;
    ecs_services: number;
  };
  resources: Resources;
};

type Recommendation = {
  id: string;
  recommendation_id?: string;
  resource_id: string;
  resource_type: string;
  title: string;
  recommendation_title?: string;
  description: string;
  risk: string;
  risk_score?: number;
  confidence_score?: number;
  evidence?: string[];
  recommended_action?: string;
  verification_checklist?: string[];
  savings?: number | null;
  estimated_monthly_savings?: number | null;
  currency?: string;
  savings_status?: string;
  pricing_source?: string;
  requires_approval?: boolean;
  approval_required?: boolean;
  status: string;
  decision?: string;
  reason?: string;
};

type HistoryItem = {
  id: number;
  recommendation_id: string;
  resource_id: string;
  resource_type: string;
  recommendation_title: string;
  decision: string;
  reason?: string;
  decided_at: string;
};

type Page =
  | 'overview'
  | 'infrastructure'
  | 'costs'
  | 'recommendations'
  | 'history';

type ResourceFilter = 'all' | 'EC2' | 'EBS' | 'ECS';

// --------------------------------------------------
// API CONFIGURATION
// --------------------------------------------------

const API_BASE = '/api/v1';

async function apiRequest<T>(
  endpoint: string,
  options: RequestInit = {},
): Promise<T> {
  const response = await fetch(`${API_BASE}${endpoint}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...options.headers,
    },
  });

  const result = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(
      result.detail ||
      result.message ||
      `Request failed with status ${response.status}`,
    );
  }

  if (result.success === false) {
    throw new Error(result.message || 'API request failed');
  }

  return result as T;
}

// --------------------------------------------------
// HELPERS
// --------------------------------------------------

function formatDate(value?: string) {
  if (!value) return '—';

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return value;

  return date.toLocaleString();
}

function formatMoney(value?: number | null, currency = 'USD') {
  if (value === null || value === undefined) return 'Not estimated';

  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency,
    maximumFractionDigits: 2,
  }).format(value);
}

function getRiskColor(risk?: string) {
  const value = (risk || '').toLowerCase();

  if (value === 'high') return 'high';
  if (value === 'low') return 'low';

  return 'medium';
}

function getStatusColor(status?: string) {
  const value = (status || '').toLowerCase();

  if (value === 'approved') return 'approved';
  if (value === 'rejected') return 'rejected';

  return 'pending';
}

// --------------------------------------------------
// SMALL COMPONENTS
// --------------------------------------------------

function StatCard({
  title,
  value,
  subtitle,
  icon,
  accent,
}: {
  title: string;
  value: string | number;
  subtitle: string;
  icon: ReactNode;
  accent: string;
}) {
  return (
    <div className="cp-stat-card">
      <div className="cp-stat-top">
        <span>{title}</span>
        <div className={`cp-stat-icon ${accent}`}>{icon}</div>
      </div>

      <div className="cp-stat-value">{value}</div>
      <div className="cp-stat-subtitle">{subtitle}</div>
    </div>
  );
}

function SectionHeader({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="cp-section-header">
      <div>
        <h2>{title}</h2>
        <p>{description}</p>
      </div>

      {action}
    </div>
  );
}

function EmptyState({
  title,
  description,
}: {
  title: string;
  description: string;
}) {
  return (
    <div className="cp-empty">
      <CheckCircle2 size={34} />
      <h3>{title}</h3>
      <p>{description}</p>
    </div>
  );
}

// --------------------------------------------------
// MAIN APPLICATION
// --------------------------------------------------

export default function App() {
  const [activePage, setActivePage] = useState<Page>('overview');

  const [discovery, setDiscovery] = useState<Discovery | null>(null);
  const [recommendations, setRecommendations] = useState<Recommendation[]>([]);
  const [history, setHistory] = useState<HistoryItem[]>([]);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  const [search, setSearch] = useState('');
  const [resourceFilter, setResourceFilter] =
    useState<ResourceFilter>('all');

  const [expandedRecommendations, setExpandedRecommendations] =
    useState<string[]>([]);

  const [decisionReasons, setDecisionReasons] =
    useState<Record<string, string>>({});

  const [processingId, setProcessingId] = useState('');

  // --------------------------------------------------
  // LOAD DASHBOARD DATA
  // --------------------------------------------------

  async function loadDashboard(showLoader = true) {
    if (showLoader) {
      setLoading(true);
    } else {
      setRefreshing(true);
    }

    setError('');

    try {
      const [discoveryResponse, recommendationResponse, historyResponse] =
        await Promise.all([
          apiRequest<{ data: Discovery }>('/discovery'),
          apiRequest<{
            data: Recommendation[];
            summary?: {
              total?: number;
              pending?: number;
            };
          }>('/recommendations'),
          apiRequest<{ data: HistoryItem[] }>('/history'),
        ]);

      setDiscovery(discoveryResponse.data);

      setRecommendations(
        recommendationResponse.data || [],
      );

      setHistory(historyResponse.data || []);
    } catch (err) {
      console.error('Dashboard loading error:', err);

      setError(
        err instanceof Error
          ? err.message
          : 'Unable to load CloudPilot dashboard',
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }

  useEffect(() => {
    loadDashboard();
  }, []);

  // --------------------------------------------------
  // DERIVED DATA
  // --------------------------------------------------

  const resources = discovery?.resources || {
    ec2: [],
    ebs: [],
    ecs: [],
  };

  const totalResources =
    resources.ec2.length +
    resources.ebs.length +
    resources.ecs.length;

  const pendingRecommendations = recommendations.filter(
    (item) => item.status === 'pending',
  );

  const approvedRecommendations = recommendations.filter(
    (item) => item.status === 'approved',
  );

  const rejectedRecommendations = recommendations.filter(
    (item) => item.status === 'rejected',
  );

  const estimatedSavings = recommendations.reduce(
    (total, item) => {
      if (
        item.status === 'approved' &&
        item.savings_status === 'illustrative_estimate'
      ) {
        return total + (item.savings ?? item.estimated_monthly_savings ?? 0);
      }

      return total;
    },
    0,
  );

  const allResources = useMemo(() => {
    return [
      ...resources.ec2.map((item) => ({
        ...item,
        resource_type: 'EC2',
        resource_id: item.instance_id,
        display_name: item.name || item.instance_id,
        details: item.instance_type || 'EC2 instance',
      })),

      ...resources.ebs.map((item) => ({
        ...item,
        resource_type: 'EBS',
        resource_id: item.volume_id,
        display_name: item.volume_id,
        details: `${item.size_gb ?? item.size ?? '—'} GB ${item.volume_type || ''}`,
      })),

      ...resources.ecs.map((item, index) => ({
        ...item,
        resource_type: 'ECS',
        resource_id: item.service_name || item.name || `ecs-${index}`,
        display_name: item.service_name || item.name || 'ECS service',
        details: item.cluster_name || 'ECS cluster',
      })),
    ];
  }, [resources]);

  const filteredResources = allResources.filter((item) => {
    const matchesFilter =
      resourceFilter === 'all' ||
      item.resource_type === resourceFilter;

    const query = search.toLowerCase();

    const matchesSearch =
      item.display_name.toLowerCase().includes(query) ||
      item.resource_id.toLowerCase().includes(query);

    return matchesFilter && matchesSearch;
  });

  // --------------------------------------------------
  // APPROVE / REJECT RECOMMENDATION
  // --------------------------------------------------

  async function makeDecision(
    recommendation: Recommendation,
    decision: 'approved' | 'rejected',
  ) {
    const recommendationId =
      recommendation.recommendation_id || recommendation.id;

    if (!recommendationId) {
      setError('Recommendation ID is missing.');
      return;
    }

    const confirmation =
      decision === 'approved'
        ? 'Approve this recommendation? This only records your approval; it does not modify AWS infrastructure.'
        : 'Reject this recommendation?';

    if (!window.confirm(confirmation)) return;

    setProcessingId(recommendationId);
    setError('');

    try {
      await apiRequest(
        `/recommendations/${encodeURIComponent(recommendationId)}/decision`,
        {
          method: 'POST',
          body: JSON.stringify({
            decision,
            reason: decisionReasons[recommendationId] || '',
          }),
        },
      );

      await loadDashboard(false);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to save recommendation decision',
      );
    } finally {
      setProcessingId('');
    }
  }

  function toggleRecommendation(id: string) {
    setExpandedRecommendations((previous) =>
      previous.includes(id)
        ? previous.filter((item) => item !== id)
        : [...previous, id],
    );
  }

  // --------------------------------------------------
  // NAVIGATION
  // --------------------------------------------------

  const navigation = [
    {
      section: 'WORKSPACE',
      items: [
        {
          id: 'overview' as Page,
          label: 'Overview',
          icon: LayoutDashboard,
        },
        {
          id: 'infrastructure' as Page,
          label: 'Infrastructure',
          icon: Server,
        },
        {
          id: 'costs' as Page,
          label: 'Cost Intelligence',
          icon: CircleDollarSign,
        },
      ],
    },
    {
      section: 'OPTIMIZATION',
      items: [
        {
          id: 'recommendations' as Page,
          label: 'Recommendations',
          icon: Zap,
        },
        {
          id: 'history' as Page,
          label: 'Change History',
          icon: Clock,
        },
      ],
    },
  ];

  // --------------------------------------------------
  // LOADING SCREEN
  // --------------------------------------------------

  if (loading) {
    return (
      <div className="cp-loading-screen">
        <div className="cp-loading-logo">
          <Cloud size={30} />
        </div>

        <h2>CloudPilot</h2>

        <Loader2 className="cp-spinner" size={25} />

        <p>Connecting to your cloud environment...</p>
      </div>
    );
  }

  // --------------------------------------------------
  // RENDER
  // --------------------------------------------------

  return (
    <div className="cp-app">

      {/* SIDEBAR */}

      <aside className="cp-sidebar">
        <div className="cp-brand">
          <div className="cp-brand-icon">
            <Cloud size={23} />
          </div>

          <div>
            <h1>CloudPilot</h1>
            <span>Cloud intelligence</span>
          </div>
        </div>

        <div className="cp-workspace-label">
          WORKSPACE
        </div>

        {navigation.map((group) => (
          <div className="cp-nav-group" key={group.section}>
            <div className="cp-nav-heading">
              {group.section}
            </div>

            {group.items.map((item) => {
              const Icon = item.icon;

              return (
                <button
                  key={item.id}
                  className={`cp-nav-item ${
                    activePage === item.id ? 'active' : ''
                  }`}
                  onClick={() => setActivePage(item.id)}
                >
                  <Icon size={18} />

                  <span>{item.label}</span>

                  {item.id === 'recommendations' &&
                    pendingRecommendations.length > 0 && (
                      <span className="cp-nav-count">
                        {pendingRecommendations.length}
                      </span>
                    )}
                </button>
              );
            })}
          </div>
        ))}

        <div className="cp-sidebar-bottom">
          <div className="cp-connection-indicator">
            <span className="cp-status-dot" />
            <div>
              <strong>Backend connected</strong>
              <small>Mock environment</small>
            </div>
          </div>

          <div className="cp-version">
            CloudPilot MVP · v1.0
          </div>
        </div>
      </aside>

      {/* MAIN AREA */}

      <main className="cp-main">

        {/* TOP BAR */}

        <header className="cp-topbar">
          <div>
            <div className="cp-breadcrumb">
              CloudPilot <ChevronRight size={13} /> {activePage}
            </div>

            <h2>
              {activePage === 'overview' && 'Dashboard'}
              {activePage === 'infrastructure' && 'Infrastructure Explorer'}
              {activePage === 'costs' && 'Cost Intelligence'}
              {activePage === 'recommendations' && 'Recommendations'}
              {activePage === 'history' && 'Change History'}
            </h2>
          </div>

          <div className="cp-topbar-actions">
            <span className="cp-environment-badge">
              <span className="cp-status-dot" />
              MOCK ENVIRONMENT
            </span>

            <button
              className="cp-refresh-button"
              onClick={() => loadDashboard(false)}
              disabled={refreshing}
            >
              <RefreshCw
                size={16}
                className={refreshing ? 'cp-spinning' : ''}
              />
              Refresh
            </button>
          </div>
        </header>

        {/* ERROR */}

        {error && (
          <div className="cp-error-banner">
            <AlertTriangle size={18} />

            <span>{error}</span>

            <button onClick={() => setError('')}>
              <X size={17} />
            </button>
          </div>
        )}

        {/* OVERVIEW */}

        {activePage === 'overview' && (
          <div className="cp-page">

            <div className="cp-welcome">
              <div>
                <h2>Cloud infrastructure at a glance.</h2>
                <p>
                  Monitor your resources, discover optimization
                  opportunities and review recommended changes.
                </p>
              </div>

              <button
                className="cp-primary-button"
                onClick={() => setActivePage('recommendations')}
              >
                View recommendations
                <ChevronRight size={16} />
              </button>
            </div>

            <div className="cp-account-card">
              <div className="cp-account-icon">
                <Cloud size={22} />
              </div>

              <div className="cp-account-info">
                <span>CONNECTED CLOUD ACCOUNT</span>

                <strong>
                  {discovery?.account?.provider || 'AWS'}
                </strong>

                <small>
                  Account ID: {discovery?.account?.account_id || '—'}
                </small>
              </div>

              <div className="cp-account-region">
                <span>REGION</span>
                <strong>{discovery?.account?.region || '—'}</strong>
              </div>

              <div className="cp-account-mode">
                <span>CONNECTION MODE</span>
                <strong>
                  {discovery?.account?.connection_mode || 'Mock'}
                </strong>
              </div>
            </div>

            <div className="cp-stats-grid">
              <StatCard
                title="Total Resources"
                value={totalResources}
                subtitle="Discovered cloud resources"
                icon={<Server size={19} />}
                accent="blue"
              />

              <StatCard
                title="EC2 Instances"
                value={resources.ec2.length}
                subtitle="Compute resources"
                icon={<Cpu size={19} />}
                accent="purple"
              />

              <StatCard
                title="EBS Volumes"
                value={resources.ebs.length}
                subtitle="Storage resources"
                icon={<HardDrive size={19} />}
                accent="orange"
              />

              <StatCard
                title="ECS Services"
                value={resources.ecs.length}
                subtitle="Container services"
                icon={<Database size={19} />}
                accent="green"
              />
            </div>

            <div className="cp-stats-grid cp-secondary-stats">
              <StatCard
                title="Pending Reviews"
                value={pendingRecommendations.length}
                subtitle="Awaiting your decision"
                icon={<Clock size={19} />}
                accent="orange"
              />

              <StatCard
                title="Approved"
                value={approvedRecommendations.length}
                subtitle="Approved recommendations"
                icon={<CheckCircle2 size={19} />}
                accent="green"
              />

              <StatCard
                title="Rejected"
                value={rejectedRecommendations.length}
                subtitle="Rejected recommendations"
                icon={<XCircle size={19} />}
                accent="red"
              />

              <StatCard
                title="Approved Savings"
                value={formatMoney(estimatedSavings)}
                subtitle="Illustrative monthly estimate"
                icon={<CircleDollarSign size={19} />}
                accent="blue"
              />
            </div>

            <div className="cp-content-grid">
              <section className="cp-panel">
                <SectionHeader
                  title="Infrastructure overview"
                  description="Your discovered AWS resources"
                  action={
                    <button
                      className="cp-text-button"
                      onClick={() => setActivePage('infrastructure')}
                    >
                      View all <ChevronRight size={15} />
                    </button>
                  }
                />

                <div className="cp-resource-list">
                  {allResources.slice(0, 5).map((resource) => (
                    <div
                      className="cp-resource-row"
                      key={`${resource.resource_type}-${resource.resource_id}`}
                    >
                      <div className="cp-resource-icon">
                        {resource.resource_type === 'EC2' && <Cpu size={18} />}
                        {resource.resource_type === 'EBS' && <HardDrive size={18} />}
                        {resource.resource_type === 'ECS' && <Database size={18} />}
                      </div>

                      <div className="cp-resource-details">
                        <strong>{resource.display_name}</strong>
                        <small>{resource.details}</small>
                      </div>

                      <span className="cp-type-label">
                        {resource.resource_type}
                      </span>

                      <span className="cp-state">
                        {'state' in resource
                          ? resource.state
                          : '—'}
                      </span>
                    </div>
                  ))}

                  {allResources.length === 0 && (
                    <EmptyState
                      title="No resources found"
                      description="Your infrastructure discovery returned no resources."
                    />
                  )}
                </div>
              </section>

              <section className="cp-panel">
                <SectionHeader
                  title="Optimization opportunities"
                  description="Recommendations requiring attention"
                />

                {recommendations.length === 0 ? (
                  <EmptyState
                    title="Everything looks good"
                    description="No optimization recommendations were generated."
                  />
                ) : (
                  <div className="cp-opportunity-list">
                    {recommendations.slice(0, 4).map((item) => (
                      <div
                        className="cp-opportunity"
                        key={item.id}
                      >
                        <div className={`cp-risk-dot ${getRiskColor(item.risk)}`} />

                        <div>
                          <strong>
                            {item.title || item.recommendation_title}
                          </strong>

                          <small>{item.resource_type} · {item.resource_id}</small>
                        </div>

                        <span className={`cp-status ${getStatusColor(item.status)}`}>
                          {item.status}
                        </span>
                      </div>
                    ))}
                  </div>
                )}

                <button
                  className="cp-secondary-button cp-full-button"
                  onClick={() => setActivePage('recommendations')}
                >
                  Open recommendation center
                  <ChevronRight size={16} />
                </button>
              </section>
            </div>

            <div className="cp-disclaimer">
              <ShieldCheck size={17} />

              <span>
                CloudPilot currently uses mock AWS data. Recommendations
                are advisory and never modify infrastructure automatically.
              </span>
            </div>
          </div>
        )}

        {/* INFRASTRUCTURE EXPLORER */}

        {activePage === 'infrastructure' && (
          <div className="cp-page">

            <SectionHeader
              title="Infrastructure Explorer"
              description="Search and inspect discovered cloud resources."
            />

            <div className="cp-toolbar">
              <div className="cp-search">
                <Search size={17} />

                <input
                  placeholder="Search resources..."
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                />
              </div>

              <select
                value={resourceFilter}
                onChange={(event) =>
                  setResourceFilter(event.target.value as ResourceFilter)
                }
              >
                <option value="all">All resources</option>
                <option value="EC2">EC2</option>
                <option value="EBS">EBS</option>
                <option value="ECS">ECS</option>
              </select>
            </div>

            <section className="cp-panel">
              <div className="cp-table-wrap">
                <table className="cp-table">
                  <thead>
                    <tr>
                      <th>RESOURCE</th>
                      <th>RESOURCE ID</th>
                      <th>TYPE</th>
                      <th>DETAILS</th>
                      <th>STATE</th>
                    </tr>
                  </thead>

                  <tbody>
                    {filteredResources.map((resource) => (
                      <tr
                        key={`${resource.resource_type}-${resource.resource_id}`}
                      >
                        <td>
                          <strong>{resource.display_name}</strong>
                        </td>

                        <td className="cp-mono">
                          {resource.resource_id}
                        </td>

                        <td>
                          <span className="cp-type-label">
                            {resource.resource_type}
                          </span>
                        </td>

                        <td>{resource.details}</td>

                        <td>
                          <span className="cp-state">
                            {'state' in resource ? resource.state : '—'}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>

                {filteredResources.length === 0 && (
                  <EmptyState
                    title="No matching resources"
                    description="Try changing your search or resource filter."
                  />
                )}
              </div>
            </section>
          </div>
        )}

        {/* COST INTELLIGENCE */}

        {activePage === 'costs' && (
          <div className="cp-page">
            <CostIntelligence />
          </div>
        )}

        {/* RECOMMENDATIONS */}

        {activePage === 'recommendations' && (
          <div className="cp-page">

            <SectionHeader
              title="Recommendation Center"
              description="Evidence-based cloud optimization recommendations."
            />

            <div className="cp-recommendation-summary">
              <div>
                <span>Total recommendations</span>
                <strong>{recommendations.length}</strong>
              </div>

              <div>
                <span>Pending review</span>
                <strong>{pendingRecommendations.length}</strong>
              </div>

              <div>
                <span>Approved</span>
                <strong>{approvedRecommendations.length}</strong>
              </div>

              <div>
                <span>Rejected</span>
                <strong>{rejectedRecommendations.length}</strong>
              </div>
            </div>

            {recommendations.length === 0 ? (
              <section className="cp-panel">
                <EmptyState
                  title="No recommendations available"
                  description="CloudPilot has not identified any optimization opportunities."
                />
              </section>
            ) : (
              <div className="cp-recommendation-list">

                {recommendations.map((item) => {
                  const id = item.recommendation_id || item.id;

                  const expanded =
                    expandedRecommendations.includes(id);

                  const savings =
                    item.savings ??
                    item.estimated_monthly_savings;

                  const isPending = item.status === 'pending';

                  return (
                    <article
                      className="cp-recommendation-card"
                      key={id}
                    >

                      {/* CARD HEADER */}

                      <div className="cp-rec-header">
                        <div className="cp-rec-title-group">
                          <div className="cp-rec-icon">
                            {item.resource_type === 'EC2' && <Cpu size={21} />}
                            {item.resource_type === 'EBS' && <HardDrive size={21} />}
                            {item.resource_type === 'ECS' && <Database size={21} />}
                            {!['EC2', 'EBS', 'ECS'].includes(item.resource_type) && (
                              <Server size={21} />
                            )}
                          </div>

                          <div>
                            <h3>
                              {item.title || item.recommendation_title}
                            </h3>

                            <p>
                              {item.resource_type} · {item.resource_id}
                            </p>
                          </div>
                        </div>

                        <span className={`cp-status ${getStatusColor(item.status)}`}>
                          {item.status}
                        </span>
                      </div>

                      {/* DESCRIPTION */}

                      <p className="cp-rec-description">
                        {item.description}
                      </p>

                      {/* METRICS */}

                      <div className="cp-rec-metrics">

                        <div className="cp-rec-metric">
                          <span>RISK LEVEL</span>

                          <strong className={`cp-risk-text ${getRiskColor(item.risk)}`}>
                            {item.risk || 'Medium'}
                          </strong>

                          <small>
                            Risk score: {item.risk_score ?? '—'}/100
                          </small>
                        </div>

                        <div className="cp-rec-metric">
                          <span>CONFIDENCE</span>

                          <strong>
                            {item.confidence_score ?? '—'}
                            {item.confidence_score !== undefined ? '%' : ''}
                          </strong>

                          {item.confidence_score !== undefined && (
                            <div className="cp-progress-track">
                              <div
                                className="cp-progress-fill"
                                style={{
                                  width: `${Math.max(
                                    0,
                                    Math.min(100, item.confidence_score),
                                  )}%`,
                                }}
                              />
                            </div>
                          )}
                        </div>

                        <div className="cp-rec-metric">
                          <span>MONTHLY SAVINGS</span>

                          <strong className="cp-savings-value">
                            {formatMoney(savings, item.currency || 'USD')}
                          </strong>

                          <small>
                            {item.savings_status === 'illustrative_estimate'
                              ? 'Illustrative estimate'
                              : 'Not verified'}
                          </small>
                        </div>

                      </div>

                      {/* EXPAND DETAILS */}

                      <button
                        className="cp-expand-button"
                        onClick={() => toggleRecommendation(id)}
                      >
                        <span>
                          {expanded ? 'Hide details' : 'View evidence and verification'}
                        </span>

                        {expanded
                          ? <ChevronDown size={17} />
                          : <ChevronRight size={17} />}
                      </button>

                      {expanded && (
                        <div className="cp-rec-details">

                          {/* EVIDENCE */}

                          <div className="cp-detail-section">
                            <h4>
                              <Activity size={17} />
                              Evidence
                            </h4>

                            {item.evidence && item.evidence.length > 0 ? (
                              <ul className="cp-check-list">
                                {item.evidence.map((evidence, index) => (
                                  <li key={index}>
                                    <CheckCircle2 size={15} />
                                    {evidence}
                                  </li>
                                ))}
                              </ul>
                            ) : (
                              <p>No evidence details provided.</p>
                            )}
                          </div>

                          {/* ACTION */}

                          <div className="cp-detail-section">
                            <h4>
                              <Zap size={17} />
                              Recommended action
                            </h4>

                            <p>
                              {item.recommended_action ||
                                'Review this resource and verify its requirements before taking action.'}
                            </p>
                          </div>

                          {/* CHECKLIST */}

                          <div className="cp-detail-section">
                            <h4>
                              <FileCheck size={17} />
                              Verification checklist
                            </h4>

                            {item.verification_checklist &&
                            item.verification_checklist.length > 0 ? (
                              <ul className="cp-check-list">
                                {item.verification_checklist.map((check, index) => (
                                  <li key={index}>
                                    <Check size={15} />
                                    {check}
                                  </li>
                                ))}
                              </ul>
                            ) : (
                              <p>No verification checklist available.</p>
                            )}
                          </div>

                          {/* PRICING INFORMATION */}

                          {item.pricing_source && (
                            <div className="cp-pricing-note">
                              <AlertTriangle size={15} />
                              {item.pricing_source}. Savings are illustrative
                              and must be validated against actual billing.
                            </div>
                          )}

                        </div>
                      )}

                      {/* APPROVAL SECTION */}

                      {isPending && (
                        <div className="cp-decision-area">

                          <textarea
                            placeholder="Optional: Add a reason or review note..."
                            value={decisionReasons[id] || ''}
                            onChange={(event) =>
                              setDecisionReasons((previous) => ({
                                ...previous,
                                [id]: event.target.value,
                              }))
                            }
                          />

                          <div className="cp-decision-buttons">
                            <button
                              className="cp-reject-button"
                              disabled={processingId === id}
                              onClick={() => makeDecision(item, 'rejected')}
                            >
                              {processingId === id
                                ? <Loader2 size={16} className="cp-spinning" />
                                : <XCircle size={16} />}
                              Reject
                            </button>

                            <button
                              className="cp-approve-button"
                              disabled={processingId === id}
                              onClick={() => makeDecision(item, 'approved')}
                            >
                              {processingId === id
                                ? <Loader2 size={16} className="cp-spinning" />
                                : <CheckCircle2 size={16} />}
                              Approve recommendation
                            </button>
                          </div>

                        </div>
                      )}

                      {!isPending && (
                        <div className="cp-decision-complete">
                          {item.status === 'approved'
                            ? <CheckCircle2 size={17} />
                            : <XCircle size={17} />}

                          <span>
                            This recommendation has been {item.status}.
                          </span>
                        </div>
                      )}

                    </article>
                  );
                })}

              </div>
            )}

            <div className="cp-disclaimer">
              <ShieldCheck size={17} />

              <span>
                Approval records your decision only. CloudPilot does not
                automatically execute infrastructure changes.
              </span>
            </div>
          </div>
        )}

        {/* CHANGE HISTORY */}

        {activePage === 'history' && (
          <div className="cp-page">

            <SectionHeader
              title="Change History"
              description="A record of recommendation decisions made in CloudPilot."
            />

            <div className="cp-history-summary">
              <div>
                <CheckCircle2 size={20} />
                <span>Approved</span>
                <strong>
                  {history.filter((item) => item.decision === 'approved').length}
                </strong>
              </div>

              <div>
                <XCircle size={20} />
                <span>Rejected</span>
                <strong>
                  {history.filter((item) => item.decision === 'rejected').length}
                </strong>
              </div>

              <div>
                <Clock size={20} />
                <span>Total decisions</span>
                <strong>{history.length}</strong>
              </div>
            </div>

            <section className="cp-panel">
              <div className="cp-table-wrap">
                <table className="cp-table">
                  <thead>
                    <tr>
                      <th>RECOMMENDATION</th>
                      <th>RESOURCE</th>
                      <th>DECISION</th>
                      <th>REASON</th>
                      <th>DATE</th>
                    </tr>
                  </thead>

                  <tbody>
                    {history.map((item) => (
                      <tr key={item.id}>
                        <td>
                          <strong>{item.recommendation_title}</strong>
                        </td>

                        <td>
                          <span className="cp-type-label">
                            {item.resource_type}
                          </span>
                          <div className="cp-mono">
                            {item.resource_id}
                          </div>
                        </td>

                        <td>
                          <span className={`cp-status ${getStatusColor(item.decision)}`}>
                            {item.decision}
                          </span>
                        </td>

                        <td>{item.reason || '—'}</td>

                        <td>{formatDate(item.decided_at)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>

                {history.length === 0 && (
                  <EmptyState
                    title="No decisions yet"
                    description="Your approved and rejected recommendations will appear here."
                  />
                )}
              </div>
            </section>
          </div>
        )}

        {/* FOOTER */}

        <footer className="cp-footer">
          <span>CloudPilot © 2026</span>
          <span>Built for safer cloud optimization</span>
        </footer>

      </main>

      {/* GLOBAL STYLES */}

      <style>{`
        .cp-app {
          --cp-bg: #0b0e14;
          --cp-panel: #121722;
          --cp-border: #252d3b;
          --cp-text: #e8edf5;
          --cp-muted: #8994a6;
          --cp-blue: #668cff;
          display: flex;
          min-height: 100vh;
          background: var(--cp-bg);
          color: var(--cp-text);
          font-family: 'DM Sans', Inter, sans-serif;
          font-size: 14px;
        }

        .cp-app * { box-sizing: border-box; }

        .cp-sidebar {
          width: 248px;
          flex-shrink: 0;
          background: #0e131d;
          border-right: 1px solid var(--cp-border);
          padding: 25px 16px;
          display: flex;
          flex-direction: column;
          min-height: 100vh;
        }

        .cp-brand {
          display: flex;
          align-items: center;
          gap: 12px;
          padding: 0 8px 32px;
        }

        .cp-brand-icon, .cp-loading-logo {
          width: 42px;
          height: 42px;
          border-radius: 12px;
          display: grid;
          place-items: center;
          color: white;
          background: linear-gradient(135deg,#477bff,#7958e8);
        }

        .cp-brand h1 {
          font-size: 18px;
          margin: 0;
          font-weight: 750;
        }

        .cp-brand span {
          display: block;
          color: var(--cp-muted);
          font-size: 11px;
          margin-top: 3px;
        }

        .cp-workspace-label, .cp-nav-heading {
          color: #677387;
          font-size: 10px;
          font-weight: 800;
          letter-spacing: 1.2px;
          padding: 0 10px;
          margin-bottom: 12px;
        }

        .cp-nav-group { margin-top: 23px; }

        .cp-nav-item {
          display: flex;
          align-items: center;
          gap: 12px;
          width: 100%;
          border: 0;
          color: #9ca8ba;
          background: transparent;
          padding: 12px 11px;
          border-radius: 8px;
          text-align: left;
          font-size: 13px;
          margin-bottom: 4px;
        }

        .cp-nav-item:hover { background: #192131; color: white; }

        .cp-nav-item.active {
          color: #8eacff;
          background: #1b2b4b;
          font-weight: 650;
        }

        .cp-nav-count {
          margin-left: auto;
          background: #344f85;
          color: white;
          border-radius: 20px;
          padding: 2px 7px;
          font-size: 10px;
        }

        .cp-sidebar-bottom { margin-top: auto; }

        .cp-connection-indicator {
          display: flex;
          gap: 10px;
          align-items: center;
          border: 1px solid var(--cp-border);
          background: #131a26;
          border-radius: 10px;
          padding: 12px;
        }

        .cp-status-dot {
          display: inline-block;
          width: 8px;
          height: 8px;
          border-radius: 50%;
          background: #32c98c;
          flex-shrink: 0;
        }

        .cp-connection-indicator strong,
        .cp-connection-indicator small {
          display: block;
        }

        .cp-connection-indicator strong { font-size: 11px; }
        .cp-connection-indicator small { color: var(--cp-muted); font-size: 10px; margin-top: 4px; }

        .cp-version {
          color: #657185;
          text-align: center;
          font-size: 10px;
          padding-top: 15px;
        }

        .cp-main { min-width: 0; flex: 1; }

        .cp-topbar {
          height: 91px;
          border-bottom: 1px solid var(--cp-border);
          display: flex;
          align-items: center;
          justify-content: space-between;
          padding: 0 34px;
          background: #0e131d;
        }

        .cp-breadcrumb {
          display: flex;
          align-items: center;
          gap: 6px;
          color: #78859a;
          font-size: 11px;
          text-transform: capitalize;
          margin-bottom: 5px;
        }

        .cp-topbar h2 { margin: 0; font-size: 19px; }

        .cp-topbar-actions { display: flex; gap: 12px; align-items: center; }

        .cp-environment-badge {
          border: 1px solid #285b49;
          color: #68d6a8;
          border-radius: 20px;
          padding: 7px 11px;
          font-size: 9px;
          font-weight: 800;
          letter-spacing: .6px;
          display: flex;
          align-items: center;
          gap: 7px;
        }

        .cp-environment-badge .cp-status-dot { width: 6px; height: 6px; }

        .cp-refresh-button, .cp-secondary-button {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 8px;
          border: 1px solid var(--cp-border);
          border-radius: 8px;
          background: #171e2b;
          color: #dbe3f1;
          padding: 9px 13px;
          font-size: 12px;
          cursor: pointer;
        }

        .cp-refresh-button:hover, .cp-secondary-button:hover {
          background: #222d40;
        }

        .cp-page { max-width: 1500px; padding: 30px 34px; margin: auto; }

        .cp-welcome {
          display: flex;
          justify-content: space-between;
          align-items: center;
          gap: 20px;
          margin-bottom: 25px;
        }

        .cp-welcome h2 { margin: 0 0 8px; font-size: 23px; }
        .cp-welcome p { color: var(--cp-muted); margin: 0; line-height: 1.6; }

        .cp-primary-button, .cp-approve-button {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 8px;
          border: 0;
          border-radius: 8px;
          background: #4e79e8;
          color: white;
          padding: 11px 15px;
          font-weight: 650;
          cursor: pointer;
          font-size: 12px;
        }

        .cp-primary-button:hover, .cp-approve-button:hover { background: #618cff; }

        .cp-account-card {
          display: flex;
          align-items: center;
          gap: 16px;
          background: linear-gradient(110deg,#17233a,#151c2b);
          border: 1px solid #2a3a59;
          border-radius: 12px;
          padding: 20px;
          margin-bottom: 22px;
        }

        .cp-account-icon {
          width: 45px;
          height: 45px;
          border-radius: 10px;
          display: grid;
          place-items: center;
          background: #253c68;
          color: #9ab6ff;
        }

        .cp-account-info { flex: 1; }
        .cp-account-info span, .cp-account-region span, .cp-account-mode span {
          display: block;
          color: #8797b0;
          font-size: 9px;
          letter-spacing: .8px;
          margin-bottom: 5px;
        }

        .cp-account-info strong, .cp-account-region strong, .cp-account-mode strong {
          display: block;
          font-size: 13px;
        }

        .cp-account-info small { color: #a5b1c5; font-size: 10px; display: block; margin-top: 4px; }

        .cp-account-region, .cp-account-mode {
          border-left: 1px solid #34435c;
          padding-left: 25px;
          min-width: 145px;
        }

        .cp-stats-grid {
          display: grid;
          grid-template-columns: repeat(4,minmax(0,1fr));
          gap: 15px;
          margin-bottom: 16px;
        }

        .cp-secondary-stats { margin-bottom: 24px; }

        .cp-stat-card {
          background: var(--cp-panel);
          border: 1px solid var(--cp-border);
          border-radius: 11px;
          padding: 17px;
          min-width: 0;
        }

        .cp-stat-top { display: flex; align-items: center; justify-content: space-between; color: #9ca8ba; font-size: 11px; }
        .cp-stat-icon { width: 34px; height: 34px; border-radius: 9px; display: grid; place-items: center; }
        .cp-stat-icon.blue { background: #1c3155; color: #81a8ff; }
        .cp-stat-icon.purple { background: #35274e; color: #c09aff; }
        .cp-stat-icon.orange { background: #473321; color: #ffc078; }
        .cp-stat-icon.green { background: #193c32; color: #6fe0b1; }
        .cp-stat-icon.red { background: #472b35; color: #ff8b9c; }

        .cp-stat-value { font-size: 25px; font-weight: 750; margin: 15px 0 5px; overflow-wrap: anywhere; }
        .cp-stat-subtitle { font-size: 10px; color: #78859a; }

        .cp-content-grid { display: grid; grid-template-columns: 1.2fr 1fr; gap: 17px; }

        .cp-panel {
          background: var(--cp-panel);
          border: 1px solid var(--cp-border);
          border-radius: 11px;
          padding: 20px;
          min-width: 0;
        }

        .cp-section-header {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 12px;
          margin-bottom: 20px;
        }

        .cp-section-header h2 { margin: 0 0 5px; font-size: 17px; }
        .cp-section-header p { margin: 0; color: var(--cp-muted); font-size: 11px; }

        .cp-text-button {
          background: transparent;
          border: 0;
          color: #8baaff;
          display: flex;
          align-items: center;
          gap: 4px;
          font-size: 11px;
          cursor: pointer;
        }

        .cp-resource-row {
          display: flex;
          align-items: center;
          gap: 12px;
          padding: 12px 0;
          border-bottom: 1px solid #252d3b;
          min-width: 0;
        }

        .cp-resource-row:last-child { border-bottom: 0; }

        .cp-resource-icon, .cp-rec-icon {
          width: 37px;
          height: 37px;
          display: grid;
          place-items: center;
          background: #1c2b44;
          color: #90afff;
          border-radius: 9px;
          flex-shrink: 0;
        }

        .cp-resource-details { flex: 1; min-width: 0; }
        .cp-resource-details strong, .cp-resource-details small { display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
        .cp-resource-details strong { font-size: 11px; }
        .cp-resource-details small { font-size: 10px; color: var(--cp-muted); margin-top: 4px; }

        .cp-type-label {
          display: inline-block;
          color: #a9bcff;
          background: #202e4a;
          border-radius: 5px;
          padding: 5px 7px;
          font-size: 9px;
          font-weight: 750;
        }

        .cp-state { color: #aab5c6; font-size: 10px; text-transform: capitalize; }

        .cp-opportunity { display: flex; gap: 10px; align-items: center; padding: 12px 0; border-bottom: 1px solid #252d3b; }
        .cp-opportunity:last-child { border-bottom: 0; }
        .cp-opportunity > div:nth-child(2) { flex: 1; min-width: 0; }
        .cp-opportunity strong, .cp-opportunity small { display: block; }
        .cp-opportunity strong { font-size: 11px; }
        .cp-opportunity small { font-size: 10px; color: var(--cp-muted); margin-top: 4px; }

        .cp-risk-dot { width: 8px; height: 8px; border-radius: 50%; flex-shrink: 0; }
        .cp-risk-dot.low { background: #4acb9b; }
        .cp-risk-dot.medium { background: #e7a94e; }
        .cp-risk-dot.high { background: #f16e7e; }

        .cp-status {
          display: inline-block;
          padding: 5px 8px;
          border-radius: 20px;
          font-size: 9px;
          font-weight: 750;
          text-transform: capitalize;
          white-space: nowrap;
        }

        .cp-status.pending { color: #f1bd68; background: #3c3020; }
        .cp-status.approved { color: #66d8a6; background: #183a30; }
        .cp-status.rejected { color: #f28c9b; background: #42252e; }

        .cp-full-button { width: 100%; margin-top: 15px; }

        .cp-disclaimer {
          display: flex;
          align-items: center;
          gap: 10px;
          color: #9eacc1;
          background: #131c2b;
          border: 1px solid #263650;
          border-radius: 9px;
          padding: 13px 15px;
          margin-top: 20px;
          font-size: 11px;
          line-height: 1.5;
        }

        .cp-disclaimer svg { color: #86aaff; flex-shrink: 0; }

        .cp-toolbar { display: flex; gap: 12px; margin-bottom: 18px; }

        .cp-search {
          flex: 1;
          display: flex;
          align-items: center;
          gap: 9px;
          background: #151c28;
          border: 1px solid var(--cp-border);
          border-radius: 8px;
          padding: 0 12px;
          color: #8290a4;
        }

        .cp-search input {
          width: 100%;
          background: transparent;
          border: 0;
          outline: 0;
          padding: 12px 0;
          color: white;
          font: inherit;
          font-size: 12px;
        }

        .cp-toolbar select {
          background: #151c28;
          color: #dce5f2;
          border: 1px solid var(--cp-border);
          border-radius: 8px;
          padding: 0 12px;
          min-width: 140px;
        }

        .cp-table-wrap { width: 100%; overflow-x: auto; }

        .cp-table { width: 100%; border-collapse: collapse; text-align: left; min-width: 650px; }

        .cp-table th {
          color: #8190a5;
          font-size: 9px;
          letter-spacing: .8px;
          font-weight: 750;
          padding: 12px;
          border-bottom: 1px solid var(--cp-border);
        }

        .cp-table td {
          padding: 14px 12px;
          border-bottom: 1px solid #252d3b;
          color: #b5c0d0;
          font-size: 11px;
          vertical-align: middle;
        }

        .cp-table tr:last-child td { border-bottom: 0; }
        .cp-table td strong { color: #e4eaf3; font-weight: 600; }

        .cp-mono { font-family: monospace; font-size: 10px !important; }

        .cp-recommendation-summary {
          display: grid;
          grid-template-columns: repeat(4,minmax(0,1fr));
          gap: 12px;
          margin-bottom: 20px;
        }

        .cp-recommendation-summary > div {
          background: var(--cp-panel);
          border: 1px solid var(--cp-border);
          border-radius: 9px;
          padding: 15px;
        }

        .cp-recommendation-summary span, .cp-recommendation-summary strong {
          display: block;
        }

        .cp-recommendation-summary span { color: var(--cp-muted); font-size: 10px; }
        .cp-recommendation-summary strong { font-size: 23px; margin-top: 7px; }

        .cp-recommendation-list { display: flex; flex-direction: column; gap: 15px; }

        .cp-recommendation-card {
          background: var(--cp-panel);
          border: 1px solid var(--cp-border);
          border-radius: 12px;
          padding: 20px;
        }

        .cp-rec-header { display: flex; align-items: center; justify-content: space-between; gap: 15px; }

        .cp-rec-title-group { display: flex; align-items: center; gap: 12px; min-width: 0; }

        .cp-rec-title-group h3 { margin: 0; font-size: 14px; line-height: 1.5; }
        .cp-rec-title-group p { margin: 5px 0 0; color: var(--cp-muted); font-size: 10px; }

        .cp-rec-description {
          color: #aeb9ca;
          font-size: 12px;
          line-height: 1.7;
          margin: 17px 0;
        }

        .cp-rec-metrics {
          display: grid;
          grid-template-columns: repeat(3,minmax(0,1fr));
          gap: 12px;
          padding: 15px 0;
          border-top: 1px solid var(--cp-border);
          border-bottom: 1px solid var(--cp-border);
        }

        .cp-rec-metric { min-width: 0; }
        .cp-rec-metric > span { display: block; color: #8190a5; font-size: 9px; letter-spacing: .7px; margin-bottom: 7px; }
        .cp-rec-metric strong { display: block; font-size: 18px; }
        .cp-rec-metric small { display: block; font-size: 9px; color: var(--cp-muted); margin-top: 5px; }

        .cp-risk-text.low { color: #64d5a3; }
        .cp-risk-text.medium { color: #edbd68; }
        .cp-risk-text.high { color: #f17c8c; }
        .cp-savings-value { color: #72d9a9; font-size: 15px !important; }

        .cp-progress-track {
          height: 5px;
          border-radius: 10px;
          background: #293345;
          overflow: hidden;
          margin-top: 9px;
          max-width: 150px;
        }

        .cp-progress-fill { height: 100%; background: #6e9bff; border-radius: 10px; }

        .cp-expand-button {
          width: 100%;
          display: flex;
          justify-content: space-between;
          align-items: center;
          background: transparent;
          border: 0;
          color: #91adf4;
          font-size: 11px;
          padding: 14px 0;
          cursor: pointer;
          text-align: left;
        }

        .cp-rec-details {
          background: #0e141f;
          border: 1px solid #283348;
          border-radius: 9px;
          padding: 16px;
          margin-bottom: 15px;
        }

        .cp-detail-section { margin-bottom: 19px; }
        .cp-detail-section:last-child { margin-bottom: 0; }

        .cp-detail-section h4 {
          display: flex;
          align-items: center;
          gap: 8px;
          font-size: 11px;
          margin: 0 0 10px;
          color: #dbe5f5;
        }

        .cp-detail-section h4 svg { color: #8eacff; }

        .cp-detail-section p {
          font-size: 11px;
          color: #aebbd0;
          line-height: 1.7;
          margin: 0;
        }

        .cp-check-list { list-style: none; padding: 0; margin: 0; }

        .cp-check-list li {
          display: flex;
          align-items: flex-start;
          gap: 9px;
          color: #aebbd0;
          font-size: 11px;
          line-height: 1.6;
          margin: 8px 0;
        }

        .cp-check-list svg { color: #69cda5; flex-shrink: 0; margin-top: 2px; }

        .cp-pricing-note {
          display: flex;
          gap: 8px;
          align-items: flex-start;
          color: #d4ad73;
          font-size: 10px;
          line-height: 1.6;
          background: #30271b;
          padding: 10px;
          border-radius: 7px;
        }

        .cp-pricing-note svg { flex-shrink: 0; margin-top: 1px; }

        .cp-decision-area {
          border-top: 1px solid var(--cp-border);
          padding-top: 15px;
        }

        .cp-decision-area textarea {
          width: 100%;
          resize: vertical;
          min-height: 55px;
          background: #0e141f;
          border: 1px solid #2b3546;
          border-radius: 7px;
          padding: 11px;
          color: white;
          font: inherit;
          font-size: 11px;
          outline: none;
        }

        .cp-decision-area textarea:focus { border-color: #6388e7; }

        .cp-decision-buttons {
          display: flex;
          justify-content: flex-end;
          gap: 9px;
          margin-top: 11px;
        }

        .cp-reject-button {
          display: inline-flex;
          align-items: center;
          gap: 7px;
          padding: 10px 13px;
          border-radius: 7px;
          border: 1px solid #683744;
          color: #f08b9a;
          background: #321e27;
          cursor: pointer;
          font-size: 11px;
        }

        .cp-decision-complete {
          border-top: 1px solid var(--cp-border);
          padding-top: 14px;
          display: flex;
          align-items: center;
          gap: 8px;
          color: #9fbaaF;
          font-size: 11px;
        }

        .cp-decision-complete svg { color: #67d4a3; }

        .cp-history-summary {
          display: grid;
          grid-template-columns: repeat(3,minmax(0,1fr));
          gap: 13px;
          margin-bottom: 20px;
        }

        .cp-history-summary > div {
          display: flex;
          align-items: center;
          gap: 11px;
          background: var(--cp-panel);
          border: 1px solid var(--cp-border);
          border-radius: 9px;
          padding: 16px;
        }

        .cp-history-summary svg { color: #82a7ff; }
        .cp-history-summary span { flex: 1; color: #a6b2c4; font-size: 11px; }
        .cp-history-summary strong { font-size: 19px; }

        .cp-empty {
          padding: 35px 15px;
          text-align: center;
          color: #8996aa;
        }

        .cp-empty svg { color: #65cfa3; }
        .cp-empty h3 { color: #e1e8f2; font-size: 14px; margin: 10px 0 5px; }
        .cp-empty p { font-size: 11px; margin: 0; line-height: 1.6; }

        .cp-error-banner {
          display: flex;
          align-items: center;
          gap: 10px;
          margin: 18px 34px 0;
          padding: 12px 14px;
          border: 1px solid #78414b;
          background: #321e27;
          color: #ffb4bd;
          border-radius: 8px;
          font-size: 12px;
        }

        .cp-error-banner span { flex: 1; }
        .cp-error-banner button { background: transparent; border: 0; color: inherit; cursor: pointer; }

        .cp-footer {
          display: flex;
          justify-content: space-between;
          gap: 10px;
          color: #667388;
          border-top: 1px solid var(--cp-border);
          padding: 17px 34px;
          font-size: 10px;
        }

        .cp-loading-screen {
          min-height: 100vh;
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          background: #0b0e14;
          color: #e8edf5;
          gap: 14px;
        }

        .cp-loading-screen h2 { margin: 0; }
        .cp-loading-screen p { color: #8994a6; font-size: 12px; }
        .cp-spinner { color: #7da0ff; animation: cp-spin 1s linear infinite; }
        .cp-spinning { animation: cp-spin 1s linear infinite; }

        @keyframes cp-spin { to { transform: rotate(360deg); } }

        @media (max-width: 1050px) {
          .cp-sidebar { width: 210px; }
          .cp-content-grid { grid-template-columns: 1fr; }
          .cp-stats-grid { grid-template-columns: repeat(2,minmax(0,1fr)); }
        }

        @media (max-width: 700px) {
          .cp-app { display: block; }
          .cp-sidebar {
            width: 100%;
            min-height: auto;
            padding: 13px;
            border-right: 0;
            border-bottom: 1px solid var(--cp-border);
          }

          .cp-brand { padding-bottom: 12px; }
          .cp-sidebar-bottom, .cp-workspace-label, .cp-nav-heading { display: none; }
          .cp-nav-group { display: flex; flex-wrap: wrap; gap: 4px; margin-top: 8px; }
          .cp-nav-item { width: auto; padding: 9px; font-size: 10px; }
          .cp-nav-item svg { width: 15px; }
          .cp-topbar { padding: 13px 17px; height: auto; gap: 10px; }
          .cp-topbar h2 { font-size: 16px; }
          .cp-topbar-actions { gap: 6px; }
          .cp-environment-badge { display: none; }
          .cp-page { padding: 20px 15px; }
          .cp-welcome { align-items: flex-start; flex-direction: column; }
          .cp-welcome h2 { font-size: 19px; }
          .cp-account-card { flex-wrap: wrap; }
          .cp-account-info { min-width: 65%; }
          .cp-account-region, .cp-account-mode { border-left: 0; padding-left: 0; min-width: 40%; }
          .cp-stats-grid { gap: 9px; }
          .cp-stat-card { padding: 12px; }
          .cp-stat-value { font-size: 20px; }
          .cp-stat-top { font-size: 10px; }
          .cp-content-grid { grid-template-columns: 1fr; }
          .cp-recommendation-summary { grid-template-columns: repeat(2,minmax(0,1fr)); }
          .cp-rec-metrics { grid-template-columns: 1fr; }
          .cp-decision-buttons { flex-wrap: wrap; }
          .cp-decision-buttons button { flex: 1; }
          .cp-history-summary { grid-template-columns: 1fr; }
          .cp-footer { padding: 15px; }
        }
      `}</style>
    </div>
  );
}






