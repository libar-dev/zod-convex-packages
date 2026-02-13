# Security Policy

This security policy applies to all packages in the @libar-dev/zod-convex ecosystem:

- @libar-dev/zod-convex-core
- @libar-dev/zod-convex-ids
- @libar-dev/zod-convex-tables
- @libar-dev/zod-convex-codecs
- @libar-dev/zod-convex-gen
- @libar-dev/zod-convex-builders
- @libar-dev/eslint-plugin-zod-convex

## Supported Versions

We actively support the following versions with security updates:

| Version | Supported          | Status              |
| ------- | ------------------ | ------------------- |
| 0.1.x   | :white_check_mark: | Active development  |

## Security Best Practices

### 1. Use `.strict()` on All Schemas

**Recommendation**: Always use `.strict()` on Zod schemas to prevent data pollution:

```typescript
// Secure: Rejects unexpected fields
export const UsersTableSchema = z.object({
  email: z.string().email(),
  name: z.string()
}).strict();

// Insecure: Allows arbitrary fields
export const UsersTableSchema = z.object({
  email: z.string().email(),
  name: z.string()
}); // Missing .strict()
```

**Why**: Without `.strict()`, external sources (AI providers, user input) can inject unexpected fields into your database.

### 2. TypeScript Loader Security (zod-convex-gen)

The generator executes code in your schema files during build time:

**Safe Usage:**
- Run in CI/CD pipelines with trusted code
- Run locally on your own schema files
- Run in controlled build environments

**Unsafe Usage:**
- Running on schemas from untrusted sources
- Executing with elevated privileges unnecessarily
- Running in production environments

### 3. Generated Code Review

We recommend:
- Reviewing generated validators before first commit
- Using version control to track changes
- Running security scans on your complete codebase

### 4. Authentication Wrappers (zod-convex-builders)

When using authentication wrappers:
- Implement proper authentication logic in your `getUser` function
- Validate all user tokens against your authentication provider
- Use branded types for type-safe user IDs
- Never trust user-provided authentication claims

## Reporting a Vulnerability

We take security vulnerabilities seriously. If you discover a security issue, please report it responsibly.

### How to Report

**DO NOT** create a public GitHub issue for security vulnerabilities.

Instead, please email us at: **security@libar.ai**

Include in your report:
1. **Description**: Clear description of the vulnerability
2. **Impact**: Potential impact and attack scenarios
3. **Reproduction**: Steps to reproduce the issue
4. **Environment**: Node.js version, package version, OS
5. **Package**: Which @libar-dev/zod-convex-* package is affected
6. **Proposed Fix**: If you have suggestions (optional)

### Response Timeline

After submitting a vulnerability report:

1. **Acknowledgment**: We will acknowledge receipt within 48 hours
2. **Assessment**: We will assess the vulnerability within 5 business days
3. **Updates**: We will keep you informed of our progress
4. **Fix Timeline**: Critical vulnerabilities will be patched within 7 days
5. **Disclosure**: We will coordinate public disclosure with you
6. **Credit**: We will credit you in the security advisory (if desired)

### Severity Levels

| Severity | CVSS Score | Response Time | Examples |
|----------|------------|---------------|----------|
| Critical | 9.0-10.0 | 24-48 hours | Remote code execution, privilege escalation |
| High | 7.0-8.9 | 3-5 days | Authentication bypass, significant data exposure |
| Medium | 4.0-6.9 | 7-14 days | Limited data exposure, minor privilege escalation |
| Low | 0.1-3.9 | 30 days | Informational issues, best practice violations |

## Security Updates

Security updates are released as patch versions and announced via:
- GitHub Security Advisories
- NPM advisory database
- Release notes in CHANGELOG.md
- GitHub Releases page

### Subscribing to Security Updates

To receive security notifications:
1. **Watch** the GitHub repository
2. Enable **Security Alerts** in your repository settings
3. Monitor the [GitHub Releases](https://github.com/libar-dev/zod-convex-packages/releases) page

## Dependency Security

All packages in this ecosystem are monitored for vulnerabilities using:
- npm audit
- Dependabot alerts
- Manual security reviews

### Core Dependencies

- `zod`: Schema validation library
- `convex`: Backend platform (peer dependency)

We actively monitor these dependencies and update promptly when security issues are discovered.

## Additional Resources

- [Convex Security Best Practices](https://docs.convex.dev/security)
- [Zod Documentation](https://zod.dev)
- [OWASP Top 10](https://owasp.org/www-project-top-ten/)

## Contact

For security-related questions:
- **Email**: security@libar.ai
- **GitHub Issues**: For non-security bugs only

---

**Last Updated**: 2025-01
