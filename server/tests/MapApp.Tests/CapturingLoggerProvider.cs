using System.Collections.Concurrent;
using Microsoft.Extensions.Logging;

namespace MapApp.Tests;

/// <summary>One captured log call: category, level and the attached exception (if any).</summary>
public sealed record LogEntry(string Category, LogLevel Level, Exception? Exception, string Message);

/// <summary>Records every log call so tests can assert on levels and on whether a stack trace was attached.</summary>
public sealed class CapturingLoggerProvider : ILoggerProvider
{
    private readonly ConcurrentQueue<LogEntry> _entries = new();

    public IReadOnlyCollection<LogEntry> Entries => _entries.ToArray();

    public ILogger CreateLogger(string categoryName) => new CapturingLogger(categoryName, _entries);

    public void Dispose()
    {
    }

    private sealed class CapturingLogger(string category, ConcurrentQueue<LogEntry> entries) : ILogger
    {
        public IDisposable? BeginScope<TState>(TState state)
            where TState : notnull => null;

        public bool IsEnabled(LogLevel logLevel) => true;

        public void Log<TState>(LogLevel logLevel, EventId eventId, TState state, Exception? exception, Func<TState, Exception?, string> formatter) =>
            entries.Enqueue(new LogEntry(category, logLevel, exception, formatter(state, exception)));
    }
}
