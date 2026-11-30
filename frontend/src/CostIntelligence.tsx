
import {
    Activity,
    AlertCircle,
    Calculator,
    Cloud,
    Database,
    RefreshCw,
    Server,
    TrendingDown,
} from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import './CostIntelligence.css'

interface CostBreakdown {
  ec2_monthly_cost_usd: number
  ebs_monthly_cost_usd: number
  ecs_fargate_monthly_cost_usd: number
}

interface ResourceEstimate {
  resource_id: string
  resource_type: string
  monthly_cost_usd: number
  pricing_status: string
  state?: string
  instance_type?: string
  volume_type?: string
  size_gb?: number
  running_tasks?: number
}

interface CostData {
  currency: string
  period: string
  pricing_mode: string
  estimate_status: string
  total_monthly_estimated_cost_usd: number
  breakdown: CostBreakdown
  resource_count: number
  resources: ResourceEstimate[]
  unsupported_resources: {
    resource_id: string
    resource_type: string
    reason: string
  }[]
  assumptions: string[]
}

interface CostResponse {
  success: boolean
  message: string
  data: CostData
}

const formatCurrency = (value: number, currency = 'USD') =>
  new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value)

function CostIntelligence() {
  const [costData, setCostData] = useState<CostData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const fetchCosts = useCallback(async () => {
    setLoading(true)
    setError('')

    try {
      const response = await fetch('/api/v1/costs')

      if (!response.ok) {
        throw new Error(`Cost API returned HTTP ${response.status}`)
      }

      const result: CostResponse = await response.json()

      if (!result.success || !result.data) {
        throw new Error('The cost API returned an invalid response.')
      }

      setCostData(result.data)
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to load cost information.'
      )
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchCosts()
  }, [fetchCosts])

  const breakdown = useMemo(() => {
    if (!costData) return []

    return [
      {
        name: 'Amazon EC2',
        key: 'ec2',
        cost: costData.breakdown.ec2_monthly_cost_usd,
        icon: Server,
        color: 'ec2',
      },
      {
        name: 'Amazon EBS',
        key: 'ebs',
        cost: costData.breakdown.ebs_monthly_cost_usd,
        icon: Database,
        color: 'ebs',
      },
      {
        name: 'ECS Fargate',
        key: 'ecs',
        cost: costData.breakdown.ecs_fargate_monthly_cost_usd,
        icon: Cloud,
        color: 'ecs',
      },
    ]
  }, [costData])

  if (loading && !costData) {
    return (
      <div className="cost-state">
        <RefreshCw className="spin" size={25} />
        <p>Calculating infrastructure costs...</p>
      </div>
    )
  }

  if (error && !costData) {
    return (
      <div className="cost-error">
        <AlertCircle size={30} />
        <h3>Failed to load cost intelligence</h3>
        <p>{error}</p>
        <button className="cost-button" onClick={fetchCosts}>
          <RefreshCw size={16} />
          Try again
        </button>
      </div>
    )
  }

  if (!costData) return null

  const total = costData.total_monthly_estimated_cost_usd

  return (
    <div className="cost-page">
      <div className="cost-page-header">
        <div>
          <div className="cost-eyebrow">
            <Activity size={15} />
            CLOUD FINANCIAL INTELLIGENCE
          </div>
          <h1>Cost Intelligence</h1>
          <p>
            Understand your infrastructure spending and identify
            potential optimization opportunities.
          </p>
        </div>

        <button
          className="cost-button"
          onClick={fetchCosts}
          disabled={loading}
        >
          <RefreshCw size={16} className={loading ? 'spin' : ''} />
          Refresh costs
        </button>
      </div>

      {error && (
        <div className="cost-inline-error">
          <AlertCircle size={16} />
          {error}. Showing the last successfully loaded data.
        </div>
      )}

      <div className="cost-notice">
        <AlertCircle size={17} />
        <div>
          <strong>Mock pricing mode</strong>
          <span>
            These are illustrative cost estimates, not actual AWS billing
            figures or live AWS pricing.
          </span>
        </div>
      </div>

      <div className="cost-summary-grid">
        <div className="cost-summary-card cost-total-card">
          <div className="cost-card-label">
            <Calculator size={18} />
            Estimated monthly spend
          </div>
          <h2>{formatCurrency(total, costData.currency)}</h2>
          <span className="cost-card-footnote">
            Based on currently discovered resources
          </span>
        </div>

        <div className="cost-summary-card">
          <div className="cost-card-label">
            <Cloud size={18} />
            Resources estimated
          </div>
          <h2>{costData.resource_count}</h2>
          <span className="cost-card-footnote">
            Across EC2, EBS and ECS
          </span>
        </div>

        <div className="cost-summary-card">
          <div className="cost-card-label">
            <Activity size={18} />
            Estimate status
          </div>
          <h2 className="cost-status-value">
            {costData.estimate_status === 'complete'
              ? 'Complete'
              : 'Partial'}
          </h2>
          <span className="cost-card-footnote">
            {costData.unsupported_resources.length} unsupported resources
          </span>
        </div>
      </div>

      <div className="cost-content-grid">
        <section className="cost-panel">
          <div className="cost-panel-header">
            <div>
              <h3>Cost breakdown</h3>
              <p>Estimated monthly spend by service</p>
            </div>
            <span className="cost-period">MONTHLY</span>
          </div>

          <div className="cost-breakdown-list">
            {breakdown.map((item) => {
              const percentage =
                total > 0 ? (item.cost / total) * 100 : 0

              const Icon = item.icon

              return (
                <div className="cost-breakdown-item" key={item.key}>
                  <div className="cost-breakdown-top">
                    <div className="cost-service-name">
                      <span className={`cost-service-icon ${item.color}`}>
                        <Icon size={19} />
                      </span>
                      <span>{item.name}</span>
                    </div>

                    <div className="cost-service-value">
                      <strong>
                        {formatCurrency(item.cost, costData.currency)}
                      </strong>
                      <span>{percentage.toFixed(1)}%</span>
                    </div>
                  </div>

                  <div className="cost-progress-track">
                    <div
                      className={`cost-progress-fill ${item.color}`}
                      style={{ width: `${percentage}%` }}
                    />
                  </div>
                </div>
              )
            })}
          </div>
        </section>

        <section className="cost-panel">
          <div className="cost-panel-header">
            <div>
              <h3>Cost overview</h3>
              <p>Current infrastructure estimate</p>
            </div>
            <TrendingDown size={20} />
          </div>

          <div className="cost-overview-total">
            {formatCurrency(total, costData.currency)}
          </div>
          <p className="cost-overview-caption">
            Estimated monthly infrastructure cost
          </p>

          <div className="cost-overview-divider" />

          <div className="cost-overview-row">
            <span>Pricing mode</span>
            <strong>Mock estimates</strong>
          </div>
          <div className="cost-overview-row">
            <span>Billing period</span>
            <strong>730 hours / month</strong>
          </div>
          <div className="cost-overview-row">
            <span>Currency</span>
            <strong>{costData.currency}</strong>
          </div>
          <div className="cost-overview-row">
            <span>Resources counted</span>
            <strong>{costData.resource_count}</strong>
          </div>
        </section>
      </div>

      <section className="cost-panel cost-resource-panel">
        <div className="cost-panel-header">
          <div>
            <h3>Resource-level cost estimates</h3>
            <p>Estimated monthly cost for each discovered resource</p>
          </div>
          <span className="cost-period">
            {costData.resources.length} RESOURCES
          </span>
        </div>

        <div className="cost-table-wrapper">
          <table className="cost-table">
            <thead>
              <tr>
                <th>Resource ID</th>
                <th>Service</th>
                <th>Configuration</th>
                <th>State</th>
                <th>Monthly estimate</th>
              </tr>
            </thead>
            <tbody>
              {costData.resources.map((resource, index) => {
                let configuration = '—'

                if (resource.instance_type) {
                  configuration = resource.instance_type
                } else if (resource.volume_type) {
                  configuration = `${resource.size_gb} GB ${resource.volume_type}`
                } else if (resource.running_tasks !== undefined) {
                  configuration = `${resource.running_tasks} running tasks`
                }

                return (
                  <tr key={`${resource.resource_id}-${index}`}>
                    <td className="cost-resource-id">
                      {resource.resource_id}
                    </td>
                    <td>{resource.resource_type}</td>
                    <td>{configuration}</td>
                    <td>
                      {resource.state ? (
                        <span className="cost-state-tag">
                          {resource.state}
                        </span>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td className="cost-resource-price">
                      {formatCurrency(
                        resource.monthly_cost_usd,
                        costData.currency
                      )}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>

        {costData.resources.length === 0 && (
          <p className="cost-empty">No resources were found.</p>
        )}
      </section>

      {costData.unsupported_resources.length > 0 && (
        <section className="cost-panel">
          <h3>Resources without pricing data</h3>
          {costData.unsupported_resources.map((resource) => (
            <div className="cost-unsupported-row" key={resource.resource_id}>
              <strong>{resource.resource_id}</strong>
              <span>{resource.reason}</span>
            </div>
          ))}
        </section>
      )}

      <section className="cost-assumptions">
        <h3>Pricing assumptions and limitations</h3>
        <p>
          CloudPilot currently uses a local mock pricing model.
          Estimates should not be treated as actual or forecast AWS charges.
        </p>
        <ul>
         {costData.assumptions.map((assumption, index) => (
            <li key={index}>{assumption}</li>
          ))}
        </ul>
      </section>
    </div>
  )
}

export default CostIntelligence
