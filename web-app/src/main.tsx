import { render } from 'preact';
import { App } from './App';
import './styles/console.css';
import './styles/pocket.css';
import './styles/onboarding.css';

render(<App />, document.getElementById('app')!);
