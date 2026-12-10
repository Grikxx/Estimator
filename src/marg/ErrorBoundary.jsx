import React from 'react'
export default class ErrorBoundary extends React.Component {
 state={error:null}
 static getDerivedStateFromError(error){return {error}}
 render(){return this.state.error?<section role="alert"><h2>Unable to display this screen</h2><p>{this.state.error.message}</p><button onClick={()=>location.reload()}>Reload saved books</button><footer>Local saved data is retained.</footer></section>:this.props.children}
}
