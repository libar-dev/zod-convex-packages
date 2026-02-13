# Security Policy

## Supported Versions

We actively support the following versions of @libar-dev/zod-convex-gen with security updates:

| Version | Supported          | Status              |
| ------- | ------------------ | ------------------- |
| 0.1.x   | :white_check_mark: | Active development  |

## Security Best Practices

### General Guidelines

1. **Always use latest version**: Security fixes are released promptly in patch versions
2. **Review generated code**: While the generator is secure, always review generated validators before committing
3. **Secure your schemas**: Zod schemas should use `.strict()` to prevent field injection
4. **Validate inputs**: Use the generated validators for all data entering your system

### Known Security Considerations

#### 1. Schema Validation with .strict()

**Recommendation**: Always use `.strict()` on Zod schemas to prevent data pollution:

```typescript
// ✅ Secure: Rejects unexpected fields
export const UsersTableSchema = z.object({
  email: z.string().email(),
  name: z.string()
}).strict();

// ❌ Insecure: Allows arbitrary fields
export const UsersTableSchema = z.object({
  email: z.string().email(),
  name: z.string()
}); // Missing .strict()
```

**Why**: Without `.strict()`, external sources (AI providers, user input) can inject unexpected fields into your database.

#### 2. TypeScript Loader Security

The generator uses various TypeScript loaders (tsx, ts-node, esbuild, swc). These loaders:
- Execute code in your schema files during build time
- Should only be used in trusted development/build environments
- **Never run the generator on untrusted schema files**

**Safe Usage**:
- ✅ Run in CI/CD pipelines with trusted code
- ✅ Run locally on your own schema files
- ✅ Run in controlled build environments

**Unsafe Usage**:
- ❌ Running on schemas from untrusted sources
- ❌ Executing with elevated privileges unnecessarily
- ❌ Running in production environments

#### 3. Generated Code Review

While the generator produces deterministic output, we recommend:
- Reviewing generated validators before first commit
- Using version control to track changes
- Running security scans on your complete codebase

#### 4. Dependency Security

This package depends on:
- `@libar-dev/zod-convex-core`: Core conversion engine (maintained by Libar AI)
- `zod`: Schema validation library (community-maintained)
- `convex`: Backend platform (peer dependency)

We actively monitor dependencies for vulnerabilities using:
- npm audit
- Dependabot alerts
- Manual security reviews

## Reporting a Vulnerability

We take security vulnerabilities seriously. If you discover a security issue, please report it responsibly.

### How to Report

**DO NOT** create a public GitHub issue for security vulnerabilities.

Instead, please email us at:
**security@libar.ai**

Include in your report:
1. **Description**: Clear description of the vulnerability
2. **Impact**: Potential impact and attack scenarios
3. **Reproduction**: Steps to reproduce the issue
4. **Environment**: Node.js version, package version, OS
5. **Proposed Fix**: If you have suggestions (optional)

### What to Expect

After submitting a vulnerability report:

1. **Acknowledgment**: We will acknowledge receipt within 48 hours
2. **Assessment**: We will assess the vulnerability within 5 business days
3. **Updates**: We will keep you informed of our progress
4. **Fix Timeline**: Critical vulnerabilities will be patched within 7 days
5. **Disclosure**: We will coordinate public disclosure with you
6. **Credit**: We will credit you in the security advisory (if desired)

### Vulnerability Severity Levels

We categorize vulnerabilities based on impact:

**Critical** (CVSS 9.0-10.0):
- Remote code execution
- Privilege escalation
- Data breach potential
- Response time: 24-48 hours

**High** (CVSS 7.0-8.9):
- Authentication bypass
- Significant data exposure
- Denial of service
- Response time: 3-5 days

**Medium** (CVSS 4.0-6.9):
- Limited data exposure
- Minor privilege escalation
- Response time: 7-14 days

**Low** (CVSS 0.1-3.9):
- Informational issues
- Best practice violations
- Response time: 30 days

### Bug Bounty Program

We do not currently have a formal bug bounty program. However, we deeply appreciate security research and will:
- Credit researchers in security advisories
- Provide public recognition
- Consider implementing suggested fixes

## Security Updates

Security updates are released as patch versions (e.g., 1.0.1 → 1.0.2) and announced via:
- GitHub Security Advisories
- NPM advisory database
- Release notes in CHANGELOG.md
- GitHub Releases page

### Subscribing to Security Updates

To receive security notifications:
1. **Watch** the GitHub repository
2. Enable **Security Alerts** in your repository settings
3. Follow us on [Twitter/X](https://twitter.com/libar_ai) (if available)
4. Monitor the [GitHub Releases](https://github.com/libar-dev/zod-convex-packages/releases) page

## Vulnerability Disclosure Policy

### Our Commitments

We commit to:
- Responding to reports within 48 hours
- Providing regular updates on vulnerability status
- Crediting researchers appropriately
- Fixing critical vulnerabilities promptly
- Coordinating public disclosure

### Our Expectations

We ask that security researchers:
- Report vulnerabilities privately first
- Allow reasonable time for fixes before public disclosure
- Do not exploit vulnerabilities for malicious purposes
- Do not access or modify data without permission
- Act in good faith

## Security Audit History

### Internal Reviews
- **2025-10**: Package audit before open-source release
  - Code review: No vulnerabilities found
  - Dependency audit: All dependencies up-to-date
  - Test coverage: 95%+ coverage on critical paths

### External Audits
- No external security audits conducted yet
- We welcome community security reviews

## Additional Resources

- **Convex Security Best Practices**: https://docs.convex.dev/security
- **Zod Security Considerations**: https://zod.dev
- **OWASP Top 10**: https://owasp.org/www-project-top-ten/

## Contact

For security-related questions:
- **Email**: security@libar.ai
- **GitHub Issues**: For non-security bugs only
- **Twitter/X**: @libar_ai (public communication only)

---

**Last Updated**: 2026-02-13
**Version**: 0.1.0
