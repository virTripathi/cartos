import type { CampaignRecord, CampaignVersion } from './domain'

type ListFilter = {
  query?: string
  status?: CampaignRecord['status']
  segment?: string
}

export class CampaignStore {
  private readonly campaigns = new Map<string, CampaignRecord>()

  save(record: CampaignRecord): CampaignRecord {
    this.campaigns.set(record.campaignId, record)
    return record
  }

  get(campaignId: string): CampaignRecord | undefined {
    return this.campaigns.get(campaignId)
  }

  list(filter: ListFilter): CampaignRecord[] {
    const loweredQuery = filter.query?.toLowerCase()
    return [...this.campaigns.values()]
      .filter((item) => (filter.status ? item.status === filter.status : true))
      .filter((item) =>
        filter.segment ? item.context.segment?.toLowerCase() === filter.segment.toLowerCase() : true,
      )
      .filter((item) => {
        if (!loweredQuery) return true
        return (
          item.campaignId.toLowerCase().includes(loweredQuery) ||
          item.context.productSummary.toLowerCase().includes(loweredQuery) ||
          item.activeVersion.strategy.summary.toLowerCase().includes(loweredQuery)
        )
      })
      .sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1))
  }

  recentSummaries(limit: number): string[] {
    return [...this.campaigns.values()]
      .sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1))
      .slice(0, limit)
      .map((item) => item.activeVersion.strategy.summary)
  }

  appendVersion(campaignId: string, version: CampaignVersion, status: CampaignRecord['status']): CampaignRecord {
    const existing = this.campaigns.get(campaignId)
    if (!existing) {
      throw new Error(`campaign not found: ${campaignId}`)
    }

    const next: CampaignRecord = {
      ...existing,
      updatedAt: version.createdAt,
      status,
      activeVersion: version,
      versions: [...existing.versions, version],
    }
    this.campaigns.set(campaignId, next)
    return next
  }
}

