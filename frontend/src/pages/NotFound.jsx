import {Link} from 'react-router-dom';import {Button} from '../components/UI';
export default function NotFound(){return <main className="not-found"><div><span className="eyebrow">404 · PAGE NOT FOUND</span><h1>Looks like this queue went nowhere.</h1><p>The page you’re looking for may have moved or doesn’t exist.</p><Button to="/">Back to home</Button></div></main>}
