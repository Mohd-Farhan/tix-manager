import { TestBed, ComponentFixture } from '@angular/core/testing';
import { SentimentBadgeComponent } from './sentiment-badge.component';

describe('SentimentBadgeComponent', () => {
  let component: SentimentBadgeComponent;
  let fixture: ComponentFixture<SentimentBadgeComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [SentimentBadgeComponent],
    }).compileComponents();

    fixture = TestBed.createComponent(SentimentBadgeComponent);
    component = fixture.componentInstance;
  });

  it('should render nothing when sentiment is null or empty', () => {
    component.sentiment = null;
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.sentiment-badge')).toBeNull();
  });

  it.each([
    ['POSITIVE', 'sentiment-positive', 'Positive'],
    ['NEUTRAL', 'sentiment-neutral', 'Neutral'],
    ['NEGATIVE', 'sentiment-negative', 'Negative'],
    ['FRUSTRATED', 'sentiment-frustrated', 'Frustrated'],
    ['distressed', 'sentiment-unknown', 'Distressed'],
  ])('should apply %s class for sentiment "%s"', (input, expectedClass, expectedLabel) => {
    component.sentiment = input;
    fixture.detectChanges();

    const badge = fixture.nativeElement.querySelector('.sentiment-badge');
    expect(badge).toBeTruthy();
    expect(badge.classList.contains(expectedClass)).toBe(true);
    expect(badge.textContent).toContain(expectedLabel);
  });
});
