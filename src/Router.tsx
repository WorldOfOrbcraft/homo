import {lazy,Suspense} from 'react'
import App from './App'
const Admin=lazy(()=>import('./Admin'))
export default function Router(){return <Suspense fallback={<p>正在加载…</p>}>{location.pathname==='/admin'?<Admin/>:<App/>}</Suspense>}
