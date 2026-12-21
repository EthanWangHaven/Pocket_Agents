import { render } from 'preact';
import { App } from './App';
import './styles/console.css';
import './styles/pocket.css';

render(<App />, document.getElementById('app')!);
