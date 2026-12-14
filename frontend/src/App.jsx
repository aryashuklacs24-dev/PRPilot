import React, { useState, useEffect } from 'react';

const API_BASE = '/api';

export default function App() {
  // Repository inputs
  const [repoInput, setRepoInput] = useState('octocat/Spoon-Knife');
  const [filterState, setFilterState] = useState('all');
  const [userRepos, setUserRepos] = useState([]);
  const [loadingUserRepos, setLoadingUserRepos] = useState(false);
  const [userReposError, setUserReposError] = useState(null);

  // Current active parsed coordinates
  const [currentOwner, setCurrentOwner] = useState('octocat');
  const [currentRepo, setCurrentRepo] = useState('Spoon-Knife');

  // Backend Health
  const [backendStatus, setBackendStatus] = useState('checking'); // 'healthy' | 'offline' | 'checking'
  const [backendMessage, setBackendMessage] = useState('');

  // Pull Requests
  const [pullRequests, setPullRequests] = useState([]);
  const [loadingPRs, setLoadingPRs] = useState(false);
  const [selectedPR, setSelectedPR] = useState(null);
  const [prDetails, setPrDetails] = useState(null);
  const [loadingDetails, setLoadingDetails] = useState(false);

  // Active Tab: 'diff' | 'findings' | 'publish' | 'changelog' | 'history'
  const [activeTab, setActiveTab] = useState('diff');

  // Review Analysis State
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [analysisResult, setAnalysisResult] = useState(null);

  // Publishing State
  const [reviewMarkdown, setReviewMarkdown] = useState('');
  const [reviewEvent, setReviewEvent] = useState('COMMENT'); // 'COMMENT' | 'APPROVE' | 'REQUEST_CHANGES'
  const [applyLabels, setApplyLabels] = useState(true);
  const [showConfirmModal, setShowConfirmModal] = useState(false);
  const [isPublishing, setIsPublishing] = useState(false);
  const [publishStatus, setPublishStatus] = useState(null);

  // Changelog State
  const [changelogData, setChangelogData] = useState(null);
  const [loadingChangelog, setLoadingChangelog] = useState(false);
  const [changelogVersion, setChangelogVersion] = useState('v1.0.0');

  // History / Stats State
  const [historyStats, setHistoryStats] = useState(null);
  const [historyReviews, setHistoryReviews] = useState([]);
  const [loadingHistory, setLoadingHistory] = useState(false);

  // Notification Banner
  const [errorBanner, setErrorBanner] = useState(null);

  // Initial Check & Load
  useEffect(() => {
    checkHealth();
    fetchUserRepos();
    fetchHistoryData();
  }, []);

  const checkHealth = async () => {
    try {
      const res = await fetch(`${API_BASE}/health`);
      if (res.ok) {
        const data = await res.json();
        setBackendStatus(data.status === 'healthy' ? 'healthy' : 'warning');
        setBackendMessage(data.message || 'Connected to backend');
      } else {
        setBackendStatus('offline');
        setBackendMessage('Backend offline');
      }
    } catch {
      setBackendStatus('offline');
      setBackendMessage('Backend offline on port 5000');
    }
  };

  const fetchUserRepos = async () => {
    try {
      setLoadingUserRepos(true);
      setUserReposError(null);
      const res = await fetch(`${API_BASE}/github/user/repositories`);
      if (res.ok) {
        const json = await res.json();
        if (json.data && Array.isArray(json.data) && json.data.length > 0) {
          setUserRepos(json.data);
          setUserReposError(null);
        } else if (!json.authenticated) {
          setUserReposError('No valid GITHUB_TOKEN loaded. Public repositories can still be analyzed.');
        } else if (json.error) {
          setUserReposError(`GitHub: ${json.error}`);
        }
      }
    } catch (err) {
      setUserReposError(err.message);
    } finally {
      setLoadingUserRepos(false);
    }
  };

  const fetchHistoryData = async () => {
    try {
      setLoadingHistory(true);
      const [statsRes, reviewsRes] = await Promise.all([
        fetch(`${API_BASE}/history/stats`),
        fetch(`${API_BASE}/history/reviews`)
      ]);

      if (statsRes.ok) {
        const sJson = await statsRes.json();
        setHistoryStats(sJson.data);
      }
      if (reviewsRes.ok) {
        const rJson = await reviewsRes.json();
        setHistoryReviews(rJson.data || []);
      }
    } catch (err) {
      console.warn('Failed to load history:', err);
    } finally {
      setLoadingHistory(false);
    }
  };

  const fetchChangelog = async () => {
    if (!currentOwner || !currentRepo) return;
    try {
      setLoadingChangelog(true);
      const res = await fetch(
        `${API_BASE}/changelog/${encodeURIComponent(currentOwner)}/${encodeURIComponent(currentRepo)}?version=${encodeURIComponent(changelogVersion)}`
      );
      if (res.ok) {
        const json = await res.json();
        setChangelogData(json.data);
      } else {
        const errJson = await res.json().catch(() => ({}));
        throw new Error(errJson.message || `Failed to fetch changelog (${res.status})`);
      }
    } catch (err) {
      console.warn('Changelog fetch error:', err.message);
    } finally {
      setLoadingChangelog(false);
    }
  };

  const parseCoordinates = (input) => {
    const trimmed = input.trim();
    if (!trimmed) return null;
    const clean = trimmed.replace(/^https?:\/\/github\.com\//, '').replace(/\.git$/, '');
    const parts = clean.split('/').filter(Boolean);
    if (parts.length >= 2) {
      return { owner: parts[0], repo: parts[1] };
    }
    return null;
  };

  const handleFetchPullRequests = async (overrideTarget = null) => {
    const target = overrideTarget || parseCoordinates(repoInput);

    if (!target) {
      setErrorBanner('Please enter a repository in the format "owner/repo" or paste a GitHub URL.');
      return;
    }

    const { owner, repo } = target;
    setCurrentOwner(owner);
    setCurrentRepo(repo);
    setRepoInput(`${owner}/${repo}`);

    setErrorBanner(null);
    setLoadingPRs(true);
    setSelectedPR(null);
    setPrDetails(null);
    setAnalysisResult(null);
    setPublishStatus(null);

    try {
      const res = await fetch(
        `${API_BASE}/github/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/pull-requests?state=${filterState}&per_page=30`
      );

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.message || `GitHub error (${res.status})`);
      }

      const json = await res.json();
      setPullRequests(json.data || []);
      if (json.data && json.data.length > 0) {
        handleSelectPR(json.data[0], owner, repo);
      }
    } catch (err) {
      console.warn('GitHub fetch error:', err.message);
      setErrorBanner(`Failed to fetch PRs for ${owner}/${repo}: ${err.message}`);
    } finally {
      setLoadingPRs(false);
    }
  };

  const handleSelectPR = async (pr, owner = currentOwner, repo = currentRepo) => {
    setSelectedPR(pr);
    setLoadingDetails(true);
    setPrDetails(null);
    setAnalysisResult(null);
    setPublishStatus(null);
    setReviewMarkdown('');

    try {
      const res = await fetch(
        `${API_BASE}/github/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/pull-requests/${pr.number}`
      );

      if (!res.ok) {
        throw new Error(`Failed to load details for PR #${pr.number}`);
      }

      const json = await res.json();
      setPrDetails(json.data);

      try {
        const cachedRes = await fetch(
          `${API_BASE}/reviews/analysis/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/${pr.number}`
        );
        if (cachedRes.ok) {
          const cachedJson = await cachedRes.json();
          if (cachedJson.data) {
            setAnalysisResult(cachedJson.data.analysis);
            setReviewMarkdown(cachedJson.data.reviewMarkdown || '');
          }
        }
      } catch {
        // Cache miss is fine
      }
    } catch (err) {
      console.warn('PR details load error:', err.message);
    } finally {
      setLoadingDetails(false);
    }
  };

  const handleAnalyzePR = async () => {
    if (!selectedPR || !currentOwner || !currentRepo) return;

    setIsAnalyzing(true);
    setErrorBanner(null);

    try {
      const res = await fetch(
        `${API_BASE}/reviews/analyze/${encodeURIComponent(currentOwner)}/${encodeURIComponent(currentRepo)}/${selectedPR.number}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ forceDemoMode: false })
        }
      );

      const json = await res.json();

      if (!res.ok) {
        throw new Error(json.message || `Analysis failed (${res.status})`);
      }

      setAnalysisResult(json.data.analysis);
      setReviewMarkdown(json.data.reviewMarkdown || '');

      // Set suggested verdict
      if (json.data.analysis?.verdict) {
        setReviewEvent(json.data.analysis.verdict);
      }

      setActiveTab('findings');
      fetchHistoryData();
    } catch (err) {
      console.error('Analysis error:', err.message);
      setErrorBanner(`AI Review Error: ${err.message}`);
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleConfirmPublish = async () => {
    if (!selectedPR || !reviewMarkdown.trim() || !currentOwner || !currentRepo) return;

    setIsPublishing(true);
    setPublishStatus(null);

    try {
      // Determine auto labels based on findings and files
      const suggestedLabels = [];
      if (applyLabels) {
        if (analysisResult?.checklist?.hasCodeChanges) {
          suggestedLabels.push('backend');
        }
        if (analysisResult?.checklist?.hasDocChanges) {
          suggestedLabels.push('documentation');
        }
        if (analysisResult?.checklist?.hasTestChanges) {
          suggestedLabels.push('tests');
        }

        const hasCritical = analysisResult?.findings?.some(f => f.severity === 'Critical');
        const hasHigh = analysisResult?.findings?.some(f => f.severity === 'High');
        if (hasCritical || hasHigh) {
          suggestedLabels.push('needs-revision', 'bug');
        } else {
          suggestedLabels.push('ai-approved', 'feature');
        }
      }

      // Collect inline line-by-line comments from findings
      const inlineComments = (analysisResult?.findings || [])
        .filter(f => f.file && f.line)
        .map(f => ({
          file: f.file,
          line: f.line,
          body: `**💬 PRPilot Review [${f.severity}]**: ${f.title}\n\n${f.explanation}${f.suggestedFix ? `\n\n\`\`\`\n${f.suggestedFix}\n\`\`\`` : ''}`
        }));

      const res = await fetch(
        `${API_BASE}/reviews/submit/${encodeURIComponent(currentOwner)}/${encodeURIComponent(currentRepo)}/${selectedPR.number}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            body: reviewMarkdown,
            event: reviewEvent,
            labels: suggestedLabels,
            inlineComments
          })
        }
      );

      const json = await res.json();

      if (!res.ok) {
        throw new Error(json.message || `Submission failed with status ${res.status}`);
      }

      setPublishStatus({
        type: 'success',
        message: 'Review comment posted successfully to GitHub PR!',
        data: json.data
      });
      setShowConfirmModal(false);
      setActiveTab('publish');
      fetchHistoryData();
    } catch (err) {
      setPublishStatus({
        type: 'error',
        message: `Failed to submit review: ${err.message}`,
        data: null
      });
      setShowConfirmModal(false);
    } finally {
      setIsPublishing(false);
    }
  };

  const selectPreset = (fullName) => {
    setRepoInput(fullName);
    const coords = parseCoordinates(fullName);
    if (coords) {
      handleFetchPullRequests(coords);
    }
  };

  const severityCounts = {
    Critical: analysisResult?.findings?.filter((f) => f.severity === 'Critical').length || 0,
    High: analysisResult?.findings?.filter((f) => f.severity === 'High').length || 0,
    Medium: analysisResult?.findings?.filter((f) => f.severity === 'Medium').length || 0,
    Low: analysisResult?.findings?.filter((f) => f.severity === 'Low').length || 0
  };

  return (
    <div className="app-container">
      {/* Top Navbar */}
      <header className="app-header">
        <div className="brand-section">
          <span className="logo-badge">PRPilot</span>
          <div>
            <h1 className="brand-title">AI Pull Request Review Agent</h1>
            <p className="brand-subtitle">Autonomous Code Quality, Security & Diff Review</p>
          </div>
        </div>

        <div className="header-status">
          <button
            className={`btn btn-secondary ${activeTab === 'history' ? 'active' : ''}`}
            onClick={() => {
              setActiveTab('history');
              fetchHistoryData();
            }}
            style={{ fontSize: '11px', padding: '5px 12px' }}
          >
            📊 Review History & Stats
          </button>

          <button
            className={`btn btn-secondary ${activeTab === 'changelog' ? 'active' : ''}`}
            onClick={() => {
              setActiveTab('changelog');
              fetchChangelog();
            }}
            style={{ fontSize: '11px', padding: '5px 12px' }}
          >
            📋 Release Changelog
          </button>

          <div className="status-badge">
            <span
              className={`status-indicator ${
                backendStatus === 'healthy' ? 'green' : backendStatus === 'checking' ? 'amber' : 'red'
              }`}
            />
            <span>{backendStatus === 'healthy' ? 'Backend Online (Port 5000)' : backendMessage || 'Backend Offline'}</span>
          </div>
        </div>
      </header>

      {/* Structured Repository Selection Bar */}
      <section className="repo-bar">
        <div className="repo-bar-top">
          {/* Repository Selector Dropdown Menu */}
          {userRepos.length > 0 && (
            <select
              className="text-input"
              value={userRepos.some(r => r.fullName.toLowerCase() === repoInput.toLowerCase()) ? repoInput : ''}
              onChange={(e) => {
                if (e.target.value) {
                  selectPreset(e.target.value);
                }
              }}
              style={{ maxWidth: '200px', fontWeight: '600', color: 'var(--primary)' }}
            >
              <option value="">📁 Select Repository ({userRepos.length})...</option>
              {userRepos.map((r) => (
                <option key={r.fullName} value={r.fullName}>
                  {r.name} ({r.fullName})
                </option>
              ))}
            </select>
          )}

          <div className="unified-repo-box">
            <span className="unified-repo-icon">📂</span>
            <input
              type="text"
              className="unified-repo-input"
              placeholder="Or enter/paste any repository (e.g. octocat/Spoon-Knife)..."
              value={repoInput}
              onChange={(e) => setRepoInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleFetchPullRequests();
              }}
            />
          </div>

          <select
            className="text-input"
            value={filterState}
            onChange={(e) => setFilterState(e.target.value)}
            style={{ maxWidth: '120px' }}
          >
            <option value="all">All PRs</option>
            <option value="open">Open Only</option>
            <option value="closed">Closed / Merged</option>
          </select>

          <button
            className="btn btn-primary"
            onClick={() => handleFetchPullRequests()}
            disabled={loadingPRs}
          >
            {loadingPRs ? 'Loading...' : 'Fetch PRs'}
          </button>
        </div>

        <div className="repo-bar-bottom">
          <div className="quick-repos">
            <span>Quick Samples:</span>
            <button className="chip-btn" onClick={() => selectPreset('octocat/Spoon-Knife')}>
              octocat/Spoon-Knife
            </button>
            <button className="chip-btn" onClick={() => selectPreset('facebook/react')}>
              facebook/react
            </button>
            <button className="chip-btn" onClick={() => selectPreset('expressjs/express')}>
              expressjs/express
            </button>
          </div>

          {userReposError && (
            <span style={{ color: 'var(--warning)', fontSize: '11px', marginLeft: 'auto' }}>
              ℹ️ {userReposError}
            </span>
          )}
        </div>
      </section>

      {/* Error Alert Banner */}
      {errorBanner && (
        <div style={{ padding: '6px 20px 0', flexShrink: 0 }}>
          <div className="alert alert-error" style={{ margin: 0 }}>
            <span>⚠️ {errorBanner}</span>
            <button
              onClick={() => setErrorBanner(null)}
              style={{ background: 'none', border: 'none', color: 'inherit', marginLeft: 'auto', cursor: 'pointer' }}
            >
              ✕
            </button>
          </div>
        </div>
      )}

      {/* Main Workspace Layout */}
      <main className="main-content">
        {/* Left PR Sidebar */}
        <aside className="pr-sidebar">
          <div className="sidebar-header">
            <span className="sidebar-title">
              Pull Requests ({pullRequests.length})
            </span>
            {loadingPRs && <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Fetching...</span>}
          </div>

          <div className="pr-list">
            {pullRequests.length === 0 ? (
              <div style={{ padding: '24px 16px', textAlign: 'center', color: 'var(--text-muted)', fontSize: '12px' }}>
                {loadingPRs ? 'Loading pull requests...' : 'No pull requests found. Try fetching a repo above.'}
              </div>
            ) : (
              pullRequests.map((pr) => {
                const isSelected = selectedPR?.number === pr.number;
                return (
                  <div
                    key={pr.number}
                    className={`pr-card ${isSelected ? 'active' : ''}`}
                    onClick={() => handleSelectPR(pr)}
                  >
                    <div className="pr-card-header">
                      <span className="pr-card-title">
                        #{pr.number} {pr.title}
                      </span>
                      <span className={`state-tag ${pr.state}`}>{pr.state}</span>
                    </div>

                    <div className="pr-card-meta">
                      <span>👤 {pr.author}</span>
                      <span>•</span>
                      <span>📅 {new Date(pr.createdAt).toLocaleDateString()}</span>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </aside>

        {/* Right Detail Workspace */}
        <section className="detail-workspace">
          {/* History / Stats Tab View */}
          {activeTab === 'history' ? (
            <div className="tab-pane">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
                <h2 style={{ fontSize: '18px', fontWeight: '700', color: 'var(--text-primary)' }}>
                  📊 Persistent Review History & Analytics
                </h2>
                <button className="btn btn-secondary" onClick={fetchHistoryData} disabled={loadingHistory}>
                  {loadingHistory ? 'Refreshing...' : '🔄 Refresh Data'}
                </button>
              </div>

              {/* Stats Counters */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '14px', marginBottom: '20px' }}>
                <div className="file-card" style={{ padding: '16px', textAlign: 'center' }}>
                  <div style={{ fontSize: '24px', fontWeight: '700', color: 'var(--primary)' }}>
                    {historyStats?.totalReviews || 0}
                  </div>
                  <div style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>Total PRs Analyzed</div>
                </div>

                <div className="file-card" style={{ padding: '16px', textAlign: 'center' }}>
                  <div style={{ fontSize: '24px', fontWeight: '700', color: 'var(--success)' }}>
                    {historyStats?.totalSubmissions || 0}
                  </div>
                  <div style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>Published to GitHub</div>
                </div>

                <div className="file-card" style={{ padding: '16px', textAlign: 'center' }}>
                  <div style={{ fontSize: '24px', fontWeight: '700', color: 'var(--error)' }}>
                    {historyStats?.severityBreakdown?.critical || 0}
                  </div>
                  <div style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>Critical Bugs Found</div>
                </div>

                <div className="file-card" style={{ padding: '16px', textAlign: 'center' }}>
                  <div style={{ fontSize: '24px', fontWeight: '700', color: 'var(--warning)' }}>
                    {historyStats?.severityBreakdown?.high || 0}
                  </div>
                  <div style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>High Severity Issues</div>
                </div>
              </div>

              {/* Recent Review Log */}
              <div className="findings-bar">
                <h3 style={{ fontSize: '14px', fontWeight: '700', color: 'var(--text-primary)' }}>
                  Persistent Review Log ({historyReviews.length})
                </h3>
                <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                  Saved in `backend/data_store/reviews.json`
                </span>
              </div>

              {historyReviews.length === 0 ? (
                <div className="empty-state">
                  <h3>No Past Reviews Stored</h3>
                  <p>When you analyze pull requests, they are permanently stored and tracked here.</p>
                </div>
              ) : (
                historyReviews.map((rev, idx) => (
                  <div key={idx} className="finding-card low">
                    <div className="finding-title-row">
                      <span className="finding-title">
                        {rev.owner}/{rev.repo} — PR #{rev.prNumber}: {rev.pullRequest?.title}
                      </span>
                      <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                        {new Date(rev.updatedAt).toLocaleString()}
                      </span>
                    </div>
                    <div style={{ fontSize: '12px', color: 'var(--text-secondary)', marginTop: '4px' }}>
                      {rev.analysis?.summary}
                    </div>
                    <div style={{ marginTop: '8px', display: 'flex', gap: '8px' }}>
                      <span className="severity-pill low">
                        {rev.analysis?.findings?.length || 0} finding(s)
                      </span>
                      <span className="severity-pill medium">
                        Verdict: {rev.analysis?.verdict || 'COMMENT'}
                      </span>
                    </div>
                  </div>
                ))
              )}
            </div>
          ) : activeTab === 'changelog' ? (
            /* Release Changelog View */
            <div className="tab-pane">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
                <div>
                  <h2 style={{ fontSize: '18px', fontWeight: '700', color: 'var(--text-primary)' }}>
                    📋 Automated Release Changelog Engine
                  </h2>
                  <p style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>
                    Aggregates merged pull requests for <strong>{currentOwner}/{currentRepo}</strong> and generates formatted release notes.
                  </p>
                </div>

                <div style={{ display: 'flex', gap: '8px' }}>
                  <input
                    type="text"
                    value={changelogVersion}
                    onChange={(e) => setChangelogVersion(e.target.value)}
                    className="text-input"
                    style={{ width: '90px' }}
                    placeholder="v1.0.0"
                  />
                  <button className="btn btn-primary" onClick={fetchChangelog} disabled={loadingChangelog}>
                    {loadingChangelog ? 'Generating...' : '⚡ Generate Notes'}
                  </button>
                </div>
              </div>

              {changelogData ? (
                <div>
                  <div className="summary-badges" style={{ marginBottom: '16px' }}>
                    <span className="severity-pill low">🚀 {changelogData.categories?.features || 0} Features</span>
                    <span className="severity-pill medium">🐛 {changelogData.categories?.bugFixes || 0} Bug Fixes</span>
                    <span className="severity-pill low">📚 {changelogData.categories?.documentation || 0} Docs</span>
                    <span className="severity-pill low">🔧 {changelogData.categories?.maintenance || 0} Refactoring</span>
                  </div>

                  <div className="file-card" style={{ padding: '16px' }}>
                    <div style={{ fontSize: '13px', fontWeight: '600', marginBottom: '8px' }}>Markdown Output:</div>
                    <pre className="code-fix-block" style={{ maxHeight: '350px', overflowY: 'auto' }}>
                      {changelogData.markdown}
                    </pre>
                  </div>
                </div>
              ) : (
                <div className="empty-state">
                  <h3>No Changelog Generated Yet</h3>
                  <p>Click "Generate Notes" to inspect recent merged PRs and build automated release notes.</p>
                </div>
              )}
            </div>
          ) : !selectedPR ? (
            <div className="empty-state">
              <h3>Select a Pull Request to Review</h3>
              <p>
                Choose any pull request from the left list to inspect changed files, review raw diffs, and generate review findings.
              </p>
            </div>
          ) : (
            <>
              {/* PR Header */}
              <div className="pr-detail-header">
                <div className="pr-detail-info">
                  <h2>
                    #{selectedPR.number} {selectedPR.title}
                    <span className={`state-tag ${selectedPR.state}`}>{selectedPR.state}</span>
                  </h2>
                  <div className="pr-branches">
                    <span>{selectedPR.baseBranch || 'main'}</span>
                    <span style={{ color: 'var(--text-muted)' }}> ← </span>
                    <span>{selectedPR.headBranch || selectedPR.author}</span>
                    <span style={{ marginLeft: '12px', color: 'var(--text-secondary)' }}>
                      Author: {selectedPR.author || 'contributor'}
                    </span>
                  </div>
                </div>

                <div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
                  {selectedPR.htmlUrl && (
                    <a
                      href={selectedPR.htmlUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="btn btn-secondary"
                      style={{ fontSize: '12px', textDecoration: 'none' }}
                    >
                      View on GitHub ↗
                    </a>
                  )}

                  <button
                    className="btn btn-primary"
                    onClick={handleAnalyzePR}
                    disabled={isAnalyzing || loadingDetails}
                  >
                    {isAnalyzing ? 'Analyzing Diff...' : '⚡ Analyze PR'}
                  </button>
                </div>
              </div>

              {/* Navigation Tabs */}
              <nav className="nav-tabs">
                <button
                  className={`tab-btn ${activeTab === 'diff' ? 'active' : ''}`}
                  onClick={() => setActiveTab('diff')}
                >
                  Changed Files & Diff ({prDetails?.files?.length || 0})
                </button>
                <button
                  className={`tab-btn ${activeTab === 'findings' ? 'active' : ''}`}
                  onClick={() => setActiveTab('findings')}
                >
                  AI Review Findings {analysisResult?.findings ? `(${analysisResult.findings.length})` : ''}
                </button>
                <button
                  className={`tab-btn ${activeTab === 'publish' ? 'active' : ''}`}
                  onClick={() => setActiveTab('publish')}
                >
                  Publish to GitHub
                </button>
              </nav>

              {/* Tab 1: Changed Files & Diff View */}
              {activeTab === 'diff' && (
                <div className="tab-pane">
                  {loadingDetails ? (
                    <div style={{ padding: '32px', textAlign: 'center', color: 'var(--text-secondary)' }}>
                      Loading pull request diffs and changed files...
                    </div>
                  ) : !prDetails?.files || prDetails.files.length === 0 ? (
                    <div className="empty-state">
                      <h3>No Modified Files Available</h3>
                      <p>This pull request may not contain accessible diff patches or might be merged/empty.</p>
                    </div>
                  ) : (
                    prDetails.files.map((file, idx) => (
                      <div key={idx} className="file-card">
                        <div className="file-header">
                          <span>{file.filename}</span>
                          <div className="file-stats">
                            <span className="additions">+{file.additions}</span>
                            <span className="deletions">-{file.deletions}</span>
                            <span style={{ color: 'var(--text-muted)' }}>({file.status})</span>
                          </div>
                        </div>

                        <div className="diff-content">
                          {file.patch ? (
                            file.patch.split('\n').map((line, lIdx) => {
                              const isHunk = line.startsWith('@@');
                              const isAdd = line.startsWith('+') && !line.startsWith('+++');
                              const isDel = line.startsWith('-') && !line.startsWith('---');
                              return (
                                <div
                                  key={lIdx}
                                  className={`diff-line ${isHunk ? 'hunk' : isAdd ? 'add' : isDel ? 'del' : ''}`}
                                >
                                  {line}
                                </div>
                              );
                            })
                          ) : (
                            <div style={{ padding: '10px 14px', color: 'var(--text-muted)' }}>
                              No inline diff patch provided by GitHub for this file.
                            </div>
                          )}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              )}

              {/* Tab 2: AI Review Findings */}
              {activeTab === 'findings' && (
                <div className="tab-pane">
                  {!analysisResult ? (
                    <div className="empty-state">
                      <h3>No Findings Available Yet</h3>
                      <p>Click "Analyze PR" in the top bar to inspect diffs and generate structured findings.</p>
                      <button
                        className="btn btn-primary"
                        onClick={handleAnalyzePR}
                        disabled={isAnalyzing}
                        style={{ marginTop: '14px' }}
                      >
                        {isAnalyzing ? 'Analyzing Diff...' : '⚡ Analyze PR Now'}
                      </button>
                    </div>
                  ) : (
                    <>
                      {/* Findings Summary Header */}
                      <div className="findings-bar">
                        <div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                            <span style={{ fontSize: '14px', fontWeight: '600' }}>
                              Verdict:
                            </span>
                            <span
                              className={`severity-pill ${
                                analysisResult.verdict === 'REQUEST_CHANGES' ? 'critical' : 'low'
                              }`}
                            >
                              {analysisResult.verdict || 'COMMENT'}
                            </span>
                          </div>
                          <div className="summary-badges">
                            {severityCounts.Critical > 0 && (
                              <span className="severity-pill critical">
                                {severityCounts.Critical} Critical
                              </span>
                            )}
                            {severityCounts.High > 0 && (
                              <span className="severity-pill high">
                                {severityCounts.High} High
                              </span>
                            )}
                            {severityCounts.Medium > 0 && (
                              <span className="severity-pill medium">
                                {severityCounts.Medium} Medium
                              </span>
                            )}
                            {severityCounts.Low > 0 && (
                              <span className="severity-pill low">
                                {severityCounts.Low} Low
                              </span>
                            )}
                          </div>
                        </div>

                        <div style={{ textAlign: 'right' }}>
                          <span style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>
                            Engine: {analysisResult.provider || 'PRPilot Review Engine'}
                          </span>
                        </div>
                      </div>

                      {/* Quality Checklist: Tests & Docs */}
                      {analysisResult.checklist && (
                        <div
                          style={{
                            display: 'flex',
                            gap: '12px',
                            marginBottom: '16px',
                            padding: '12px 16px',
                            backgroundColor: 'var(--bg-card)',
                            border: '1px solid var(--border-color)',
                            borderRadius: 'var(--radius-md)'
                          }}
                        >
                          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px' }}>
                            <span>{analysisResult.checklist.testsUpdated ? '✅' : '⚠️'}</span>
                            <span style={{ fontWeight: '600', color: 'var(--text-primary)' }}>Tests:</span>
                            <span style={{ color: analysisResult.checklist.testsUpdated ? 'var(--success)' : 'var(--warning)' }}>
                              {analysisResult.checklist.testsUpdated ? 'Automated tests verified' : 'No tests found in PR'}
                            </span>
                          </div>

                          <span style={{ color: 'var(--border-color)' }}>|</span>

                          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px' }}>
                            <span>{analysisResult.checklist.docsUpdated ? '✅' : 'ℹ️'}</span>
                            <span style={{ fontWeight: '600', color: 'var(--text-primary)' }}>Documentation:</span>
                            <span style={{ color: analysisResult.checklist.docsUpdated ? 'var(--success)' : 'var(--text-secondary)' }}>
                              {analysisResult.checklist.docsUpdated ? 'Documentation updated' : 'No doc/README changes'}
                            </span>
                          </div>
                        </div>
                      )}

                      {/* Findings List */}
                      {analysisResult.findings?.length === 0 ? (
                        <div className="alert alert-success">
                          ✅ <strong>Clean Diff:</strong> No vulnerabilities, security defects, or quality issues detected.
                        </div>
                      ) : (
                        analysisResult.findings.map((f, i) => (
                          <div
                            key={f.id || i}
                            className={`finding-card ${f.severity ? f.severity.toLowerCase() : 'medium'}`}
                          >
                            <div className="finding-title-row">
                              <span className="finding-title">{i + 1}. {f.title}</span>
                              <span className={`severity-pill ${f.severity ? f.severity.toLowerCase() : 'medium'}`}>
                                {f.severity}
                              </span>
                            </div>

                            <div className="finding-loc">
                              📄 {f.file} {f.line ? `(Line ${f.line})` : ''}
                            </div>

                            <div className="finding-desc">{f.explanation}</div>

                            {f.suggestedFix && (
                              <div>
                                <div style={{ fontSize: '11px', color: 'var(--text-secondary)', marginBottom: '4px' }}>
                                  Suggested Remediation:
                                </div>
                                <div className="code-fix-block">{f.suggestedFix}</div>
                              </div>
                            )}
                          </div>
                        ))
                      )}
                    </>
                  )}
                </div>
              )}

              {/* Tab 3: Publish to GitHub */}
              {activeTab === 'publish' && (
                <div className="tab-pane">
                  {publishStatus && (
                    <div className={`alert ${publishStatus.type === 'success' ? 'alert-success' : 'alert-error'}`}>
                      <div>
                        <strong>{publishStatus.type === 'success' ? 'Success:' : 'Error:'}</strong> {publishStatus.message}
                        {publishStatus.data && (
                          <div style={{ marginTop: '6px', fontSize: '12px' }}>
                            <span>Review ID: {publishStatus.data.id}</span> • <span>State: {publishStatus.data.state}</span>
                            {publishStatus.data.htmlUrl && (
                              <div>
                                <a
                                  href={publishStatus.data.htmlUrl}
                                  target="_blank"
                                  rel="noreferrer"
                                  style={{ color: 'var(--primary)', fontWeight: '600' }}
                                >
                                  View Live Comment on GitHub ↗
                                </a>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  )}

                  <div style={{ marginBottom: '16px' }}>
                    <h3 style={{ fontSize: '15px', fontWeight: '600', marginBottom: '6px' }}>
                      Publish Review Comment to PR #{selectedPR.number}
                    </h3>
                    <p style={{ fontSize: '12px', color: 'var(--text-secondary)', marginBottom: '10px' }}>
                      Inspect or customize the markdown review before posting to GitHub:
                    </p>

                    <div style={{ display: 'flex', gap: '16px', alignItems: 'center', marginBottom: '10px' }}>
                      <label style={{ fontSize: '12px', fontWeight: '600', color: 'var(--text-secondary)' }}>
                        Verdict Event:
                        <select
                          className="text-input"
                          value={reviewEvent}
                          onChange={(e) => setReviewEvent(e.target.value)}
                          style={{ marginLeft: '6px', padding: '4px 8px' }}
                        >
                          <option value="COMMENT">COMMENT (Feedback Only)</option>
                          <option value="APPROVE">APPROVE (Passes Review)</option>
                          <option value="REQUEST_CHANGES">REQUEST_CHANGES (Has Issues)</option>
                        </select>
                      </label>

                      <label style={{ fontSize: '12px', color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <input
                          type="checkbox"
                          checked={applyLabels}
                          onChange={(e) => setApplyLabels(e.target.checked)}
                        />
                        Auto-apply GitHub labels (`ai-reviewed`, `ai-approved` / `needs-revision`)
                      </label>
                    </div>

                    <textarea
                      value={reviewMarkdown}
                      onChange={(e) => setReviewMarkdown(e.target.value)}
                      rows={12}
                      style={{
                        width: '100%',
                        backgroundColor: 'var(--bg-tertiary)',
                        border: '1px solid var(--border-color)',
                        borderRadius: 'var(--radius-md)',
                        color: 'var(--text-primary)',
                        fontFamily: 'var(--font-mono)',
                        fontSize: '12px',
                        padding: '12px',
                        boxSizing: 'border-box'
                      }}
                      placeholder={
                        analysisResult
                          ? 'Review markdown will appear here...'
                          : 'Please analyze the PR first to generate findings.'
                      }
                    />
                  </div>

                  <div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
                    <button
                      className="btn btn-success"
                      onClick={() => setShowConfirmModal(true)}
                      disabled={!reviewMarkdown.trim() || isPublishing}
                    >
                      🚀 Publish Review to GitHub
                    </button>

                    <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                      Requires explicit confirmation before sending. Uses backend credentials.
                    </span>
                  </div>
                </div>
              )}
            </>
          )}
        </section>
      </main>

      {/* Confirmation Modal */}
      {showConfirmModal && (
        <div className="modal-overlay">
          <div className="modal-content">
            <h3 className="modal-header">Confirm Review Submission</h3>
            <p style={{ fontSize: '13px', color: 'var(--text-primary)', marginBottom: '14px' }}>
              Are you sure you want to post this review comment ({reviewEvent}) to GitHub PR <strong>#{selectedPR?.number}</strong> in{' '}
              <strong>{currentOwner}/{currentRepo}</strong>?
            </p>

            <div className="alert alert-warning" style={{ fontSize: '11px' }}>
              ⚠️ This will submit an official review comment directly to the GitHub Pull Request using your backend credentials.
            </div>

            <div className="modal-actions">
              <button
                className="btn btn-secondary"
                onClick={() => setShowConfirmModal(false)}
                disabled={isPublishing}
              >
                Cancel
              </button>
              <button
                className="btn btn-primary"
                onClick={handleConfirmPublish}
                disabled={isPublishing}
              >
                {isPublishing ? 'Submitting to GitHub...' : 'Confirm & Post to GitHub'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
