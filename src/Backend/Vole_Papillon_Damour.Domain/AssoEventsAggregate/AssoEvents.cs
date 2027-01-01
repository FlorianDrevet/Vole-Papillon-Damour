using Vole_Papillon_Damour.Domain.AssoEventsAggregate.Entities;
using Vole_Papillon_Damour.Domain.AssoEventsAggregate.ValueObjects;
using Vole_Papillon_Damour.Domain.Common.Models;
using Vole_Papillon_Damour.Domain.EventsAggregate.ValueObjects;

namespace Vole_Papillon_Damour.Domain.AssoEventsAggregate;

public sealed class AssoEvents : AggregateRoot<AssoEventsId>
{
    public string Name { get; private set; } = null!;
    public Uri? UrlImage { get; set; } = null!;
    public EventsType EventsType { get; set; } = null!;
    public LiveTheme LiveTheme { get; private set; } = new(LiveTheme.LiveThemeEnum.Classic);
    public DateTimeOffset DateStart { get; set; }
    public DateTimeOffset? DateEnd { get; set; }
    public DateTimeOffset? HourOpenDoors { get; set; }
    public DateTimeOffset? HourCloseDoors { get; set; }
    public Uri? UrlRegistration { get; set; }
    public Uri? UrlImageMap { get; set; }
    public Adresse Adresse { get; set; } = null!;
    public string Description { get; set; } = null!;
    public bool BingoHasBeenWon { get; set; } = false;
    public bool IsCancelled { get; private set; }

    /// <summary>
    /// Optional cash total recorded for the book fair. Prices are deliberately
    /// not attached to individual books: the association only knows the amount
    /// counted at the till after the fair.
    /// </summary>
    public decimal? BookRevenue { get; private set; }
    
    public int CurrentPartieIndex { get; set; } = 0;

    /// <summary>
    /// Incremented by every live tableau change. It orders the snapshots sent to
    /// the public tableau and lets each API replica detect changes made on another one.
    /// </summary>
    public int LiveRevision { get; private set; }

    /// <summary>
    /// True while the pause screen is displayed. Shared by every device following the
    /// live tableau; the public tableau is not affected.
    /// </summary>
    public bool LivePaused { get; private set; }
    
    private IList<Partie>? _parties = new List<Partie>();
    public IReadOnlyList<Partie>? Parties => _parties?.AsReadOnly();
    
    private IList<int> _bingoNumeros = new List<int>();
    public IReadOnlyList<int> BingoNumeros => _bingoNumeros.AsReadOnly();

    private AssoEvents(AssoEventsId id,
        string name,
        Uri? urlImage,
        EventsType eventsType,
        DateTimeOffset dateStart,
        DateTimeOffset? dateEnd,
        DateTimeOffset? hourOpenDoors,
        DateTimeOffset? hourCloseDoors,
        Adresse adresse,
        string description,
        Uri? urlRegistration,
        Uri? urlImageMap,
        IList<int> bingoNumeros,
        IList<Partie> parties,
        bool bingoHasBeenWon,
        int currentPartieIndex)
        : base(id)
    {
        Name = name;
        EventsType = eventsType;
        DateStart = dateStart;
        DateEnd = dateEnd;
        Adresse = adresse;
        Description = description;
        HourOpenDoors = hourOpenDoors;
        HourCloseDoors = hourCloseDoors;
        UrlImageMap = urlImageMap;
        UrlRegistration = urlRegistration;
        BingoHasBeenWon = bingoHasBeenWon;
        _bingoNumeros = bingoNumeros;
        _parties = parties;
        CurrentPartieIndex = currentPartieIndex;
        UrlImage = urlImage;
    }

    public static AssoEvents Create(string name,
        Uri? urlImage,
        EventsType eventsType,
        DateTimeOffset dateStart,
        DateTimeOffset? dateEnd,
        DateTimeOffset? hourOpenDoors,
        DateTimeOffset? hourCloseDoors,
        Uri? urlImageMap,
        Adresse adresse,
        Uri? urlRegistration,
        IList<Partie> parties,
        string description)
    {
        return new AssoEvents(AssoEventsId.CreateUnique(),
            name, urlImage, eventsType, dateStart, dateEnd, hourOpenDoors, hourCloseDoors, adresse, description, urlRegistration, urlImageMap, [],
            parties, false, 0);
    }

    public AssoEvents()
    {
    }

    public bool Cancel()
    {
        if (IsCancelled)
        {
            return false;
        }

        IsCancelled = true;
        return true;
    }

    public void SetBookRevenue(decimal? amount)
    {
        if (amount is < 0)
        {
            throw new ArgumentOutOfRangeException(
                nameof(amount),
                "Book-fair revenue cannot be negative.");
        }

        if (amount is not null && decimal.Round(amount.Value, 2) != amount.Value)
        {
            throw new ArgumentOutOfRangeException(
                nameof(amount),
                "Book-fair revenue must have at most two decimal places.");
        }

        BookRevenue = amount;
    }
    
    public void Update(string name,
        Uri? urlImage,
        EventsType eventsType,
        DateTimeOffset dateStart,
        DateTimeOffset? dateEnd,
        DateTimeOffset? hourOpenDoors,
        DateTimeOffset? hourCloseDoors,
        Uri? urlImageMap,
        Adresse adresse,
        string description,
        Uri? urlRegistration)
    {
        Name = name;
        UrlImage = urlImage;
        EventsType = eventsType;
        DateStart = dateStart;
        DateEnd = dateEnd;
        HourOpenDoors = hourOpenDoors;
        HourCloseDoors = hourCloseDoors;
        UrlImageMap = urlImageMap;
        Adresse = adresse;
        Description = description;
        UrlRegistration = urlRegistration;
    }

    public void MarkLiveChange()
    {
        LiveRevision++;
    }

    /// <summary>
    /// Sets the pause without moving <see cref="LiveRevision"/>: the caller calls
    /// <see cref="MarkLiveChange"/> exactly once per command.
    /// </summary>
    /// <returns>true when the value changes.</returns>
    public bool SetLivePaused(bool paused)
    {
        if (LivePaused == paused)
        {
            return false;
        }

        LivePaused = paused;
        return true;
    }

    public bool SetLiveTheme(LiveTheme theme)
    {
        if (LiveTheme.Equals(theme))
        {
            return false;
        }

        LiveTheme = theme;
        MarkLiveChange();
        return true;
    }

    public LiveTableauStatus GetLiveStatus()
    {
        if (_parties is null || _parties.Count == 0)
        {
            return LiveTableauStatus.NotStarted;
        }

        if (CurrentPartieIndex >= _parties.Count)
        {
            return LiveTableauStatus.Finished;
        }

        return _parties.Any(partie => partie.LastNumeros.Count > 0)
            ? LiveTableauStatus.Live
            : LiveTableauStatus.NotStarted;
    }

    /// <summary>
    /// The last number drawn in the current partie, or in the closest previous
    /// partie when the current one has not drawn any number yet.
    /// </summary>
    public int? GetLastDrawnNumero()
    {
        if (_parties is null)
        {
            return null;
        }

        return _parties
            .Where(partie => partie.Index <= CurrentPartieIndex && partie.LastNumeros.Count > 0)
            .OrderByDescending(partie => partie.Index)
            .Select(partie => (int?)partie.LastNumeros[^1])
            .FirstOrDefault();
    }

    /// <summary>
    /// True when <paramref name="day"/>, a calendar day in <paramref name="zone"/>,
    /// falls between the event's start and end days. A cancelled event never happens.
    /// </summary>
    public bool IsHappeningOn(DateOnly day, TimeZoneInfo zone)
    {
        if (IsCancelled)
        {
            return false;
        }

        var firstDay = DateOnly.FromDateTime(TimeZoneInfo.ConvertTime(DateStart, zone).DateTime);
        var lastDay = DateEnd is null
            ? firstDay
            : DateOnly.FromDateTime(TimeZoneInfo.ConvertTime(DateEnd.Value, zone).DateTime);

        return firstDay <= day && day <= (lastDay < firstDay ? firstDay : lastDay);
    }

    public bool AddBingoNumero(int numero)
    {
        if (BingoHasBeenWon || _bingoNumeros.Contains(numero))
        {
            return false;
        }
        _bingoNumeros.Add(numero);
        return true;
    }

    public bool RemoveBingoNumero(int numero)
    {
        return _bingoNumeros.Remove(numero);
    }

    public bool DeletePartie(Partie partie)
    {
        var isRemoved = _parties?.Remove(partie) ?? false;
        if (!isRemoved)
        {
            return false;
        }
        var partiesAfter = _parties?.Where(p => p.Index >= partie.Index).ToList();
        if (partiesAfter is not null)
        {
            foreach (var partieAfter in partiesAfter)
            {
                partieAfter.Index--;
            }
        }
        return true;
    }

    //TODO checks
    public void AddPartie(Partie partie)
    {
        var partiesAfter = _parties?.Where(p => p.Index >= partie.Index).ToList();
        if (partiesAfter is not null)
        {
            foreach (var partieAfter in partiesAfter)
            {
                partieAfter.Index++;
            }
        } 
        var partiesBefore = _parties?.Where(p => p.Index < partie.Index).ToList();
        var allParties = partiesBefore?.Union(partiesAfter ?? new List<Partie>()).ToList();
        allParties?.Add(partie);
        _parties = allParties?.OrderBy(p => p.Index).ToList();
    }
}
