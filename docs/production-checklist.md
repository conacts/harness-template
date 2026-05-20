# Production Checklist

Source: [Vercel Production Checklist](https://vercel.com/docs/production-checklist)

This document tracks Vercel's production launch checklist in repo-local form.
It is intentionally paraphrased so the source remains the canonical reference.

## Operational Excellence

- [ ] Define an incident response plan with owners, escalation paths,
      communication channels, and rollback strategy.
- [ ] Confirm the team understands how to stage, promote, and roll back Vercel
      deployments.
- [ ] Configure monorepo build caching, including Turborepo remote cache where
      appropriate, to avoid unnecessary rebuilds.
- [ ] Plan DNS migration to Vercel DNS with no downtime.

## Security

- [ ] Implement a Content Security Policy and baseline security headers.
- [ ] Enable Deployment Protection where previews or production deployments
      should not be publicly reachable.
- [ ] Configure Vercel Firewall/WAF rules, IP blocking, managed rulesets, and
      challenge behavior where needed.
- [ ] Enable Log Drains when deployment logs need to be retained outside
      Vercel.
- [ ] Review SSL certificate setup and common certificate failure modes.
- [ ] Configure a Preview Deployment Suffix with a custom domain when previews
      need stable, recognizable URLs.
- [ ] Commit lockfiles so builds are reproducible and cacheable.
- [ ] Add rate limiting for public routes that can be abused.
- [ ] Review team roles and apply least-privilege access.
- [ ] Enable SAML SSO and SCIM where the Vercel plan supports it.
- [ ] Enable Audit Logs where the Vercel plan supports it.
- [ ] Ensure cookies comply with Vercel's allowed cookie policy where relevant.
- [ ] Add firewall rules for unwanted bot traffic.

## Reliability

- [ ] Enable Vercel Observability for debugging, performance analysis, error
      investigation, and traffic monitoring.
- [ ] Enable automatic Function failover where the Vercel plan supports it and
      the application needs multi-region redundancy.
- [ ] If using Secure Compute, configure a passive failover region where the plan
      supports it.
- [ ] Set caching headers for static assets and Function responses.
- [ ] Review where caching headers are appropriate versus Incremental Static
      Regeneration.
- [ ] Add distributed tracing instrumentation for production debugging.
- [ ] Run load tests against application and upstream dependencies when the
      launch risk warrants it.

## Performance

- [ ] Enable Speed Insights for field performance data and Core Web Vitals.
- [ ] Review Time To First Byte and identify slow routes.
- [ ] Use Image Optimization for images served by the application.
- [ ] Use Script Optimization for third-party and application scripts where
      appropriate.
- [ ] Use Font Optimization to reduce external font requests.
- [ ] Align Vercel Function regions with the origin API and database regions.
- [ ] Review third-party proxy limitations before putting another proxy in front
      of Vercel.

## Cost Optimization

- [ ] Enable Fluid compute where it improves cold starts, concurrency, and
      Function efficiency.
- [ ] Review Vercel usage guides and identify expensive usage patterns.
- [ ] Configure Spend Management and usage alerts.
- [ ] Review Vercel Function maximum duration and memory settings.
- [ ] Tune ISR revalidation windows or move to on-demand revalidation.
- [ ] Confirm image optimization pricing is current for older Vercel teams.
- [ ] Move large media files, such as GIFs and videos, to blob storage.
